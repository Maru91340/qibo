'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const seed = require('../../seedCatalog/index.js');
const { CATALOG_TYPES, COLLECTIONS, MANIFEST_ID, SCHEMA_VERSION } = require('../constants');
const { hashPayload, versionOf } = require('../catalog-core');

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function fakeDb(initial = {}) {
  let state = new Map(Object.entries(initial).map(([name, rows]) => [name, new Map(Object.entries(clone(rows)))]));
  const transactionRetries = [];

  function collectionFor(store, name) {
    if (!store.has(name)) store.set(name, new Map());
    return {
      doc(id) {
        return {
          async get() {
            return { data: clone(store.get(name).get(id) || null) };
          },
          async set({ data }) {
            store.get(name).set(id, clone(data));
            return { _id: id };
          }
        };
      }
    };
  }

  return {
    collection(name) {
      return collectionFor(state, name);
    },
    async createCollection(name) {
      if (state.has(name)) {
        const error = new Error('collection already exists');
        error.code = -501001;
        throw error;
      }
      state.set(name, new Map());
    },
    async runTransaction(callback, retries) {
      transactionRetries.push(retries);
      const staged = new Map([...state].map(([name, rows]) => [name, new Map([...rows].map(([id, row]) => [id, clone(row)]))]));
      const result = await callback({ collection: (name) => collectionFor(staged, name) });
      state = staged;
      return result;
    },
    row(name, id) {
      return clone(state.get(name) && state.get(name).get(id));
    },
    rows(name) {
      return [...((state.get(name) && state.get(name).values()) || [])].map(clone);
    },
    transactionRetries
  };
}

function catalogFixture(label) {
  const content = {};
  const snapshots = {};
  for (const type of CATALOG_TYPES) {
    const payload = { fixture: `${label}-${type}` };
    const sha256 = hashPayload(payload);
    const snapshotId = `${type}-${sha256.slice(0, 16)}`;
    content[type] = { sha256, count: 1, snapshotId };
    snapshots[snapshotId] = {
      schema: 'qbxzs-catalog-snapshot/v1',
      type,
      status: 'published',
      sha256,
      count: 1,
      payload
    };
  }
  const version = versionOf(content);
  return {
    manifest: {
      schema: SCHEMA_VERSION,
      version,
      previousVersion: null,
      publishedAt: '2026-11-01T00:00:00.000Z',
      runId: `fixture-${label}`,
      content
    },
    snapshots
  };
}

function initialState(current, history = {}, snapshots = {}) {
  return {
    [COLLECTIONS.manifests]: current ? { [MANIFEST_ID]: current } : {},
    [COLLECTIONS.manifestHistory]: history,
    [COLLECTIONS.snapshots]: snapshots,
    [COLLECTIONS.publishAudits]: {}
  };
}

test('publish request validation rejects empty content, unknown source, and invalid expectedVersion', () => {
  assert.throws(() => seed._test.requestedContent({ content: {} }), { code: 'INVALID_ARGUMENT' });
  assert.throws(() => seed._test.requestedContent({ source: 'remote', content: { meta: {} } }), { code: 'INVALID_ARGUMENT' });
  assert.throws(() => seed._test.requestedContent({ source: 'bundled', content: { meta: {} } }), { code: 'INVALID_ARGUMENT' });
  assert.throws(() => seed._test.expectedVersionOf({}), { code: 'INVALID_ARGUMENT' });
  assert.throws(() => seed._test.expectedVersionOf({ expectedVersion: '' }), { code: 'INVALID_ARGUMENT' });
  assert.throws(() => seed._test.rollbackVersionOf({ version: '0123456789abcdef' }), { code: 'INVALID_ARGUMENT' });
  assert.equal(seed._test.rollbackVersionOf({ targetVersion: '0123456789abcdef' }), '0123456789abcdef');
  assert.equal(seed._test.expectedVersionOf({ expectedVersion: null }), null);
  assert.equal(seed._test.expectedVersionOf({ expectedVersion: '0123456789abcdef' }), '0123456789abcdef');
});

test('transactional publish enforces expectedVersion CAS without writes on conflict', async () => {
  const current = catalogFixture('current');
  const db = fakeDb(initialState(current.manifest, { [current.manifest.version]: current.manifest }, current.snapshots));
  const changedPayload = { fixture: 'changed-meta' };
  const changedSha = hashPayload(changedPayload);
  const snapshots = {
    meta: {
      _id: `meta-${changedSha.slice(0, 16)}`,
      type: 'meta',
      status: 'published',
      sha256: changedSha,
      count: 1,
      payload: changedPayload
    }
  };

  await assert.rejects(
    seed._test.publishSnapshots(db, snapshots, {
      expectedVersion: '0000000000000000',
      source: 'manual',
      runId: 'seed-conflict',
      createdAt: '2026-11-03T00:00:00.000Z'
    }),
    { code: 'VERSION_CONFLICT' }
  );
  assert.equal(db.row(COLLECTIONS.manifests, MANIFEST_ID).version, current.manifest.version);
  assert.equal(db.rows(COLLECTIONS.publishAudits).length, 0);
});

test('transactional publish stores immutable history, previousVersion, and sanitized audit', async () => {
  const current = catalogFixture('current');
  const db = fakeDb(initialState(current.manifest, {}, current.snapshots));
  const changedPayload = { fixture: 'changed-meta' };
  const changedSha = hashPayload(changedPayload);
  const snapshots = {
    meta: {
      _id: `meta-${changedSha.slice(0, 16)}`,
      type: 'meta',
      status: 'published',
      sha256: changedSha,
      count: 1,
      payload: changedPayload
    }
  };

  const result = await seed._test.publishSnapshots(db, snapshots, {
    expectedVersion: current.manifest.version,
    source: 'manual',
    runId: 'seed-publish',
    createdAt: '2026-11-03T00:00:00.000Z',
    token: 'must-not-be-stored'
  });
  const live = db.row(COLLECTIONS.manifests, MANIFEST_ID);
  const audit = db.row(COLLECTIONS.publishAudits, 'seed-publish');

  assert.equal(result.status, 'published');
  assert.equal(live.previousVersion, current.manifest.version);
  assert.deepEqual(db.row(COLLECTIONS.manifestHistory, current.manifest.version).content, current.manifest.content);
  assert.deepEqual(db.row(COLLECTIONS.manifestHistory, live.version).content, live.content);
  assert.equal(audit.action, 'publish');
  assert.equal(audit.result, 'published');
  assert.equal(audit.expectedVersion, current.manifest.version);
  assert.equal(JSON.stringify(audit).includes('must-not-be-stored'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(audit, 'token'), false);
  assert.deepEqual(db.transactionRetries, [3]);
});

test('successful no-op publish still writes history and audit without replacing the manifest', async () => {
  const current = catalogFixture('current');
  const db = fakeDb(initialState(current.manifest, {}, current.snapshots));
  const result = await seed._test.publishSnapshots(db, {}, {
    expectedVersion: current.manifest.version,
    source: 'manual',
    runId: 'seed-unchanged',
    createdAt: '2026-11-03T00:30:00.000Z'
  });

  assert.equal(result.status, 'unchanged');
  assert.deepEqual(db.row(COLLECTIONS.manifests, MANIFEST_ID), current.manifest);
  assert.deepEqual(db.row(COLLECTIONS.manifestHistory, current.manifest.version).content, current.manifest.content);
  assert.equal(db.row(COLLECTIONS.publishAudits, 'seed-unchanged').result, 'unchanged');
});

test('rollback validates history snapshots then atomically restores the target version', async () => {
  const target = catalogFixture('target');
  const current = catalogFixture('current');
  const db = fakeDb(initialState(
    current.manifest,
    { [target.manifest.version]: target.manifest },
    Object.assign({}, target.snapshots, current.snapshots)
  ));

  const result = await seed._test.rollbackManifest(db, {
    expectedVersion: current.manifest.version,
    version: target.manifest.version,
    runId: 'seed-rollback',
    createdAt: '2026-11-03T01:00:00.000Z',
    token: 'must-not-be-stored'
  });
  const live = db.row(COLLECTIONS.manifests, MANIFEST_ID);
  const audit = db.row(COLLECTIONS.publishAudits, 'seed-rollback');

  assert.equal(result.status, 'rolled_back');
  assert.equal(live.version, target.manifest.version);
  assert.equal(live.previousVersion, current.manifest.version);
  assert.deepEqual(live.content, target.manifest.content);
  assert.deepEqual(db.row(COLLECTIONS.manifestHistory, current.manifest.version).content, current.manifest.content);
  assert.equal(audit.action, 'rollback');
  assert.equal(audit.result, 'rolled_back');
  assert.equal(Object.prototype.hasOwnProperty.call(audit, 'token'), false);
});

test('rollback rejects a corrupt snapshot and leaves manifest and audit unchanged', async () => {
  const target = catalogFixture('target');
  const current = catalogFixture('current');
  const corruptSnapshots = Object.assign({}, target.snapshots, current.snapshots);
  corruptSnapshots[target.manifest.content.meta.snapshotId] = Object.assign(
    {},
    corruptSnapshots[target.manifest.content.meta.snapshotId],
    { payload: { fixture: 'tampered' } }
  );
  const db = fakeDb(initialState(
    current.manifest,
    { [target.manifest.version]: target.manifest },
    corruptSnapshots
  ));

  await assert.rejects(
    seed._test.rollbackManifest(db, {
      expectedVersion: current.manifest.version,
      version: target.manifest.version,
      runId: 'seed-bad-rollback',
      createdAt: '2026-11-03T02:00:00.000Z'
    }),
    { code: 'ROLLBACK_INVALID' }
  );
  assert.equal(db.row(COLLECTIONS.manifests, MANIFEST_ID).version, current.manifest.version);
  assert.equal(db.rows(COLLECTIONS.publishAudits).length, 0);
});

test('external errors expose stable codes without internal messages', () => {
  const response = seed._test.publicFailure({ code: 'HISTORY_CONFLICT', message: 'database secret details' });
  assert.deepEqual(response, { code: 'SEED_FAILED', message: 'Catalog operation failed.' });
  assert.equal(JSON.stringify(response).includes('database secret details'), false);
});

test('validateManifestShape accepts manifests from an era with fewer catalog types (egg migration)', () => {
  // 2026-11-30 加 egg（19 类）前的现行 manifest 只有 18 类：按自身类型集校验必须通过，
  // 按当前类表硬校验必须失败（否则「新增类型后的首次发布」必撞 HISTORY_CONFLICT）
  const legacyTypes = CATALOG_TYPES.filter((type) => type !== 'egg');
  const legacy = catalogFixture('legacy-18');
  const trimmed = {};
  for (const type of legacyTypes) trimmed[type] = legacy.manifest.content[type];
  const legacyManifest = { ...legacy.manifest, version: versionOf(trimmed, legacyTypes), content: trimmed };

  seed._test.validateManifestShape(legacyManifest, 'HISTORY_CONFLICT', Object.keys(legacyManifest.content));
  assert.throws(() => seed._test.validateManifestShape(legacyManifest, 'HISTORY_CONFLICT'), { code: 'HISTORY_CONFLICT' });
});

test('publish over a pre-egg manifest backfills its history and adds the new type', async () => {
  // 2026-11-30 线上实测：现行 manifest 为 18 类旧结构时首发 egg 报 HISTORY_CONFLICT。
  // publish 对 current 的历史补写走 sameHistory → 必须按旧 manifest 自身类型集容错。
  const legacyTypes = CATALOG_TYPES.filter((type) => type !== 'egg');
  const legacy = catalogFixture('legacy-18');
  const trimmed = {};
  for (const type of legacyTypes) trimmed[type] = legacy.manifest.content[type];
  const legacyManifest = { ...legacy.manifest, version: versionOf(trimmed, legacyTypes), content: trimmed };
  const db = fakeDb(initialState(legacyManifest, { [legacyManifest.version]: legacyManifest }, legacy.snapshots));

  // bundledSeed() 直接返回内容表；publish 内部会再 normalizeContent（normalizeMeta/
  // normalizeEgg 均接受此最小合法形状）。unusedSha 声明仅示意 fixture 哈希来源。
  const stubBundled = () => ({
    // publish 循环无条件先归一 element（ordered = ['element', ...types]），stub 必须携带
    element: {
      elements: [
        { key: 'flame', name: '火', label: '火', color: '#ff5b5b', tint: '#ffeaea' },
        { key: 'unknown', name: '?', label: '无', color: '#8a93a8', tint: '#f2f4f9' }
      ],
      counters: {}
    },
    meta: { sections: [{ key: 'qibo', title: '奇波图鉴', desc: 'x', icon: 'smile', path: '/pages/qibo/list', accent: '#2f6bff' }] },
    egg: {
      notice: 'n',
      version: '1',
      items: [{
        id: 'egg-20004001',
        name: '苗鸡蛋',
        category: '指定宠蛋',
        branches: [{ key: 'kipopool4', label: '常规池', poolId: '2003', percent: 100, candidates: [{ id: '500023', name: '苗鸡', percent: 100, within: 100 }] }],
        sources: [],
        verified: true
      }]
    }
  });
  const result = await seed._test.execute(
    db,
    // 与线上发布事件同构：source='bundled' 时读函数自带 bundled.json（stub 替身）
    { action: 'publish', source: 'bundled', expectedVersion: legacyManifest.version },
    { runId: 'seed-migration', bundledSeed: stubBundled }
  );

  assert.equal(result.ok, true);
  assert.equal(result.status, 'published');
  assert.equal(result.previousVersion, legacyManifest.version);
  assert.equal(result.counts.egg, 1);
  const published = db.row(COLLECTIONS.manifests, MANIFEST_ID);
  assert.ok(published.content.egg, 'manifest gains the egg pointer');
  // 旧版本历史保留，新版本历史落库，manifest 指针前移
  assert.ok(db.row(COLLECTIONS.manifestHistory, legacyManifest.version));
  assert.ok(db.row(COLLECTIONS.manifestHistory, result.version));
  assert.equal(published.version, result.version);
});
