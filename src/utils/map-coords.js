// 地图坐标换算（与 ap-map 站点公式一致，含旋转区域；验证见 scripts/test-map-coords.mjs）。
// region 取 src/pages-explore/map/regions.js 的 MAP_REGIONS 条目：
//   { imgSize: 底图边长(2048), origW: 全分辨率边长(8192/2048), scale, originX, originZ, rotation }
// 两套坐标：
//   底图像素 (px,py)——全分辨率 UV 空间，站点 marker 的 UV 即此空间
//   世界坐标 (wx,wz)——游戏内坐标，详情页展示/复制用
//
// 站点 ki() 公式（像素→世界）：以图心为原点、y 翻转、除 scale、按 -rotation 旋转、加 origin。
// 其矩阵等价于标准 CCW 旋转 +rotation；逆向（世界→像素）即旋转 -rotation。

function applyRot(b, c, deg) {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { b: b * cos - c * sin, c: b * sin + c * cos };
}

const round2 = (n) => Number(n.toFixed(2));

// 底图 2048 空间 → 全分辨率 UV 空间
export function imgPxToUv(x, y, region) {
  const k = region.origW / region.imgSize;
  return { px: x * k, py: y * k };
}

export function uvToImgPx(px, py, region) {
  const k = region.imgSize / region.origW;
  return { x: px * k, y: py * k };
}

// 全分辨率 UV 像素 → 世界坐标
export function pxToWorld(px, py, region) {
  const u = px - region.origW / 2;
  const v = region.origW / 2 - py;
  const { b, c } = applyRot(u / region.scale, v / region.scale, region.rotation);
  return { wx: round2(b + region.originX), wz: round2(c + region.originZ) };
}

// 世界坐标 → 全分辨率 UV 像素（pxToWorld 的逆变换）
export function worldToPx(wx, wz, region) {
  const { b, c } = applyRot(wx - region.originX, wz - region.originZ, -region.rotation);
  return {
    px: round2(b * region.scale + region.origW / 2),
    py: round2(region.origW / 2 - c * region.scale)
  };
}
