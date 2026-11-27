<!DOCTYPE html><html lang="zh" data-theme="dark"> <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="蓝色星原：旅谣 (Azur Promilia) CBT3 资料站 —— 角色/奇波/装备/物品等图鉴"><link rel="icon" type="image/png" href="/icons/hero/tex_icon_hero_s_101003.png"><title>蓝色星原：旅谣 CBT3 Wiki</title><script>
      // 主题防 FOUC: 先于首帧读取 localStorage 写入 data-theme
      (function () {
        try {
          var t = localStorage.getItem("wiki-theme");
          if (t === "light" || t === "dark") {
            document.documentElement.setAttribute("data-theme", t);
          }
        } catch (e) {}
      })();
    </script><link rel="stylesheet" href="/_astro/_id_.B7qaHQrQ.css"></head> <body> <header class="site-header" data-pagefind-ignore> <div class="header-inner"> <button class="hamburger-btn" id="sidebar-toggle" type="button" aria-label="切换侧边栏菜单" aria-expanded="false"> <span class="hamburger-bar"></span> <span class="hamburger-bar"></span> <span class="hamburger-bar"></span> </button> <a class="brand" href="/"> <span class="brand-sparkle" aria-hidden="true">✦</span> <span class="brand-text">蓝色星原：旅谣 CBT3 Wiki</span> <span class="brand-en"> · 蓝色星原：旅谣 —— 角色 / 奇波 / 装备 / 物品图鉴</span> </a> <div class="header-search" id="site-search"> <form action="/items" method="get" role="search"> <input type="search" name="q" placeholder="搜索全站…" aria-label="搜索全站…" autocomplete="off"> </form> <div class="search-results" id="site-search-results" hidden></div> </div> <div class="header-actions"> <a class="changelog-nav-link" href="/changelog" title="更新日志"> <span aria-hidden="true">📋</span> <span>更新日志</span> </a>  <button class="icon-btn" id="theme-toggle" type="button" title="主题"> <span aria-hidden="true">◐</span> </button> </div> </div> </header> <div class="sidebar-backdrop" id="sidebar-backdrop" aria-hidden="true"></div> <div class="layout"> <aside class="sidebar" data-pagefind-ignore> <div class="sidebar-header-mobile"> <div class="shm-title">模块导航</div> <button class="icon-btn shm-close" id="sidebar-close" type="button" aria-label="关闭侧栏">✕</button> </div> <nav class="module-nav" aria-label="模块"> <a class="module-link active" href="/"> <img class="module-icon" src="/icons/home/tex_mainui_icon_home.png" alt=""> <span>首页</span> </a> <a class="module-link" href="/hero"> <img class="module-icon" src="/icons/hero/tex_icon_hero_s_101003.png" alt=""> <span>角色</span> <span class="module-count">23</span> </a><a class="module-link" href="/pet"> <img class="module-icon" src="/icons/pet/tex_unlock_pet_icon.png" alt=""> <span>奇波</span> <span class="module-count">204</span> </a><a class="module-link" href="/equipment"> <img class="module-icon" src="/icons/equipment/tex_unlock_equipment_icon.png" alt=""> <span>装备</span> <span class="module-count">143</span> </a><a class="module-link" href="/soulessence"> <img class="module-icon" src="/icons/soulessence/tex_unlock_soulessence_icon.png" alt=""> <span>灵子</span> <span class="module-count">75</span> </a><a class="module-link" href="/enemy"> <img class="module-icon" src="/icons/enemy/tex_icon_pet_500061.png" alt=""> <span>敌人</span> <span class="module-count">321</span> </a><a class="module-link" href="/items"> <img class="module-icon" src="/icons/item/tex_mainui_icon_bag.png" alt=""> <span>背包</span> <span class="module-count">1394</span> </a><a class="module-link" href="/achievement"> <img class="module-icon" src="/icons/achievement/tex_unlock_achievement_icon.png" alt=""> <span>成就</span> <span class="module-count">355</span> </a><a class="module-link" href="/home"> <img class="module-icon" src="/icons/home/tex_unlock_home_icon.png" alt=""> <span>家园</span> <span class="module-count">46</span> </a><a class="module-link" href="/reading"> <img class="module-icon" src="/icons/reading/tex_icon_readings_paper.png" alt=""> <span>阅读物</span> <span class="module-count">59</span> </a><a class="module-link" href="/dungeon"> <img class="module-icon" src="/icons/dungeon/tex_unlock_commission_icon.png" alt=""> <span>副本</span> <span class="module-count">170</span> </a><a class="module-link" href="/kiboduel"> <img class="module-icon" src="/icons/kiboduel/tex_unlock_kibohandbook_icon.png" alt=""> <span>奇波对决</span> <span class="module-count">90</span> </a><a class="module-link" href="/guide"> <img class="module-icon" src="/icons/guide/tex_unlock_teach_icon.png" alt=""> <span>教程</span> <span class="module-count">312</span> </a><a class="module-link" href="/task"> <img class="module-icon" src="/icons/task/tex_mainui_icon_task.png" alt=""> <span>任务</span> <span class="module-count">94</span> </a><a class="module-link" href="/abyss"> <img class="module-icon" src="/icons/abyss/tex_unlock_abyss_icon.png" alt=""> <span>日渡尘影</span> <span class="module-count">21</span> </a><a class="module-link" href="/strategy"> <img class="module-icon" src="/icons/strategy/tex_unlock_handbook_icon.png" alt=""> <span>攻略</span> <span class="module-count">1</span> </a><a class="module-link" href="/map"> <img class="module-icon" src="/icons/map/tex_icon_mapnode_csd.png" alt=""> <span>地图</span> <span class="module-count">跳转 ↗</span> </a> <div class="sidebar-divider"></div> <a class="module-link" href="/changelog"> <span class="module-icon-text" aria-hidden="true">📋</span> <span>更新日志</span> </a> </nav> </aside> <main class="main">    <section class="home-hero-banner" data-pagefind-ignore> <div class="banner-decorations" aria-hidden="true"> <div class="star-orb orb-1"></div> <div class="star-orb orb-2"></div> <div class="star-grid-pattern"></div> </div> <div class="banner-content"> <div class="banner-badge-group"> <span class="banner-badge badge-primary"> <span class="badge-dot"></span>
CBT3 测试数据
</span> <span class="banner-badge">数据版本 0.3.0</span> <span class="banner-badge">静态高速索引</span> <a href="/changelog" class="banner-badge banner-badge-link" title="查看最近更新日志"> <span>📋 更新日志</span> </a> </div> <div class="banner-title-area"> <div class="banner-title-badge" aria-hidden="true"> <span class="banner-star">✦</span> </div> <div class="banner-text"> <h1 class="banner-heading">蓝色星原：旅谣 CBT3 Wiki</h1> <p class="banner-tagline">蓝色星原：旅谣 —— 角色 / 奇波 / 装备 / 物品图鉴</p> </div> </div> <!-- 全局快速搜索框 --> <div class="hero-search-wrapper"> <form class="hero-search-form" action="/items" method="get" role="search"> <span class="hero-search-icon" aria-hidden="true">🔍</span> <input type="search" name="q" class="hero-search-input" placeholder="搜索全站物品、角色、奇波、装备、副本、任务..." aria-label="全站搜索" autocomplete="off"> <button type="submit" class="hero-search-btn">快速检索</button> </form> <div class="hero-hot-tags"> <span class="hot-tag-label">热门探索:</span> <a href="/hero/101003/" class="hot-tag-pill">寒悠悠</a><a href="/hero/102001/" class="hot-tag-pill">佩佩</a><a href="/pet/" class="hot-tag-pill">奇波图鉴</a><a href="/map" class="hot-tag-pill">大地图</a><a href="/equipment/" class="hot-tag-pill">五星装备</a><a href="/items/?bag=4" class="hot-tag-pill">料理配方</a><a href="/kiboduel/" class="hot-tag-pill">奇波对决</a> </div> </div> <!-- 数据概览看板 --> <div class="home-stats-dashboard"> <div class="stat-card"> <div class="stat-num mono">4,621+</div> <div class="stat-label">静态图鉴页面</div> </div> <div class="stat-card"> <div class="stat-num mono">16</div> <div class="stat-label">主线图鉴模块</div> </div> <div class="stat-card"> <div class="stat-num mono">3,200+</div> <div class="stat-label">收录游戏图标</div> </div> <div class="stat-card"> <div class="stat-num mono">3,308+</div> <div class="stat-label">收录图鉴条目</div> </div> </div> </div> </section>  <section class="home-featured-section"> <div class="section-header-compact"> <h2 class="section-title">⭐ 核心冒险图鉴</h2> <span class="section-subtitle">高频查询与主力养成入口</span> </div> <div class="featured-cards-grid"> <a class="featured-card card-hero-spotlight" href="/hero/"> <div class="fc-glow" aria-hidden="true"></div> <div class="fc-content"> <div class="fc-top"> <span class="fc-badge fc-badge-gold">23 名实装角色</span> <span class="fc-arrow">进入图鉴 →</span> </div> <h3 class="fc-title">角色图鉴</h3> <p class="fc-desc">详尽面板 · 技能倍率 · 临阶与星赐树加成 · 专属台词与好感资料</p> </div> <div class="fc-avatar-preview"> <img src="/icons/hero/tex_icon_hero_s_101003.png" alt="寒悠悠" class="fc-avatar"> </div> </a> <a class="featured-card card-pet-spotlight" href="/pet/"> <div class="fc-glow" aria-hidden="true"></div> <div class="fc-content"> <div class="fc-top"> <span class="fc-badge fc-badge-cyan">204 只随行奇波</span> <span class="fc-arrow">进入图鉴 →</span> </div> <h3 class="fc-title">奇波图鉴</h3> <p class="fc-desc">随行宠物 · 元素特质 · 战斗技能 · 家园工种派驻 · 骑乘能力</p> </div> <div class="fc-avatar-preview"> <img src="/icons/pet/tex_unlock_pet_icon.png" alt="奇波" class="fc-avatar"> </div> </a> </div> </section>  <div class="home-categories-wrapper"> <section class="category-section" id="section-combat"> <div class="category-header"> <div class="cat-title-wrap"> <span class="cat-icon" aria-hidden="true">⚔️</span> <h2 class="cat-title">战斗与探索</h2> <span class="cat-badge">Combat</span> </div> <p class="cat-subtitle">角色成长 · 奇波随行 · 装备搭配 · 挑战秘境 · 大地图探索</p> </div> <div class="module-card-grid"> <a class="module-card" href="/hero">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/hero/tex_icon_hero_s_101003.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>角色</span> <span class="mc-count mono">23</span> </div> <div class="mc-desc">23 名角色</div> </div>  </a><a class="module-card" href="/pet">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/pet/tex_unlock_pet_icon.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>奇波</span> <span class="mc-count mono">204</span> </div> <div class="mc-desc">204 只奇波</div> </div>  </a><a class="module-card" href="/equipment">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/equipment/tex_unlock_equipment_icon.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>装备</span> <span class="mc-count mono">143</span> </div> <div class="mc-desc">143 件装备</div> </div>  </a><a class="module-card" href="/soulessence">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/soulessence/tex_unlock_soulessence_icon.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>灵子</span> <span class="mc-count mono">75</span> </div> <div class="mc-desc">75 个灵子</div> </div>  </a><a class="module-card" href="/enemy">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/enemy/tex_icon_pet_500061.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>敌人</span> <span class="mc-count mono">321</span> </div> <div class="mc-desc">321 个敌人</div> </div>  </a><a class="module-card" href="/dungeon">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/dungeon/tex_unlock_commission_icon.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>副本</span> <span class="mc-count mono">170</span> </div> <div class="mc-desc">170 个副本</div> </div>  </a><a class="module-card" href="/abyss">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/abyss/tex_unlock_abyss_icon.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>日渡尘影</span> <span class="mc-count mono">21</span> </div> <div class="mc-desc">21 个层级</div> </div>  </a><a class="module-card" href="/map">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/map/tex_icon_mapnode_csd.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>地图</span> <span class="mc-count mono">跳转 ↗</span> </div> <div class="mc-desc">大世界探索 · 传送锚点 · 资源点位</div> </div>  </a> </div> </section><section class="category-section" id="section-life"> <div class="category-header"> <div class="cat-title-wrap"> <span class="cat-icon" aria-hidden="true">🎒</span> <h2 class="cat-title">背包与生活</h2> <span class="cat-badge">Life</span> </div> <p class="cat-subtitle">珍稀道具 · 治愈料理 · 领地营造</p> </div> <div class="module-card-grid"> <a class="module-card" href="/items">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/item/tex_mainui_icon_bag.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>背包</span> <span class="mc-count mono">1394</span> </div> <div class="mc-desc">1394 件物品</div> </div>  </a><a class="module-card" href="/home">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/home/tex_unlock_home_icon.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>家园</span> <span class="mc-count mono">46</span> </div> <div class="mc-desc">46 座建筑</div> </div>  </a> </div> </section><section class="category-section" id="section-collection"> <div class="category-header"> <div class="cat-title-wrap"> <span class="cat-icon" aria-hidden="true">🏆</span> <h2 class="cat-title">图鉴与对决</h2> <span class="cat-badge">Collection</span> </div> <p class="cat-subtitle">荣耀成就 · 奇波对决 · 世界典籍</p> </div> <div class="module-card-grid"> <a class="module-card" href="/achievement">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/achievement/tex_unlock_achievement_icon.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>成就</span> <span class="mc-count mono">355</span> </div> <div class="mc-desc">355 项成就</div> </div>  </a><a class="module-card" href="/kiboduel">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/kiboduel/tex_unlock_kibohandbook_icon.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>奇波对决</span> <span class="mc-count mono">90</span> </div> <div class="mc-desc">90 个关卡</div> </div>  </a><a class="module-card" href="/reading">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/reading/tex_icon_readings_paper.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>阅读物</span> <span class="mc-count mono">59</span> </div> <div class="mc-desc">59 本阅读物</div> </div>  </a> </div> </section><section class="category-section" id="section-guide"> <div class="category-header"> <div class="cat-title-wrap"> <span class="cat-icon" aria-hidden="true">📖</span> <h2 class="cat-title">百科与指引</h2> <span class="cat-badge">Guidance</span> </div> <p class="cat-subtitle">剧情任务 · 新手进阶 · 机制解构</p> </div> <div class="module-card-grid"> <a class="module-card" href="/task">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/task/tex_mainui_icon_task.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>任务</span> <span class="mc-count mono">94</span> </div> <div class="mc-desc">94 个任务</div> </div>  </a><a class="module-card" href="/guide">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/guide/tex_unlock_teach_icon.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>教程</span> <span class="mc-count mono">312</span> </div> <div class="mc-desc">312 条教程</div> </div>  </a><a class="module-card" href="/strategy">  <div class="mc-icon-wrap"> <img class="mc-icon" src="/icons/strategy/tex_unlock_handbook_icon.png" alt="" loading="lazy"> </div> <div class="mc-body"> <div class="mc-name"> <span>攻略</span> <span class="mc-count mono">1</span> </div> <div class="mc-desc">1 篇攻略</div> </div>  </a> </div> </section> </div>  </main> </div> <footer class="site-footer" data-pagefind-ignore> <div class="footer-inner"> <div class="footer-links"> <a href="/">首页</a> <span class="sep">·</span> <a href="/changelog">更新日志</a> </div> <p class="footer-info"> 蓝色星原：旅谣 CBT3 Wiki · 蓝色星原：旅谣 —— 角色 / 奇波 / 装备 / 物品图鉴 · 数据版本 0.3.0 </p> <p class="footer-disclaimer">本站为非官方性质，为粉丝自发制作，站内使用的游戏图片、音频、文字及相关素材的版权均归属于 ©Manjuu / ©蛮啾网络 所有。</p> </div> </footer> <script>
      // 主题切换
      (function () {
        var btn = document.getElementById("theme-toggle");
        if (btn) {
          btn.addEventListener("click", function () {
            var root = document.documentElement;
            var next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
            root.setAttribute("data-theme", next);
            try { localStorage.setItem("wiki-theme", next); } catch (e) {}
          });
        }
      })();
    </script> <script>
      // 全站搜索(pagefind): 动态加载 /pagefind/pagefind.js, 输入防抖搜索,
      // 下拉展示结果(↑↓ 选择 / Enter 打开 / Esc 关闭 / 点击外部关闭)。
      // 生产构建后 pagefind 索引位于 dist/pagefind/, dev 模式无索引时静默降级为原表单提交。
      (function () {
        var root = document.getElementById("site-search");
        if (!root) return;
        var input = root.querySelector('input[type="search"]');
        var panel = document.getElementById("site-search-results");
        if (!input || !panel) return;
        var form = root.querySelector("form");
        var pf = null;
        var pfLoading = null;
        var timer = null;
        var items = [];
        var active = -1;
        var moduleNames = {
          hero: "角色", pet: "奇波", equipment: "装备", items: "物品",
          food: "料理", soulessence: "灵子", task: "任务", dungeon: "副本",
          achievement: "成就", enemy: "敌人", kiboduel: "奇波对战",
          home: "家园", reading: "阅读", guide: "攻略", map: "地图",
        };
        function loadPagefind() {
          if (pf) return Promise.resolve(pf);
          if (pfLoading) return pfLoading;
          pfLoading = import(/* @vite-ignore */ "/pagefind/pagefind.js")
            .then(function (mod) {
              var api = mod.default || mod;
              return api.init().then(function () { pf = api; return api; });
            })
            .catch(function () { pf = null; return null; })
            .finally(function () { pfLoading = null; });
          return pfLoading;
        }
        function moduleLabel(url) {
          var seg = url.replace(/^\//, "").split("/")[0] || "";
          return moduleNames[seg] || seg;
        }
        function hide() {
          panel.hidden = true;
          panel.textContent = "";
          items = [];
          active = -1;
        }
        function render(list) {
          items = list;
          active = -1;
          panel.textContent = "";
          if (!list.length) {
            var empty = document.createElement("div");
            empty.className = "search-empty";
            empty.textContent = "无结果";
            panel.appendChild(empty);
            panel.hidden = false;
            return;
          }
          list.forEach(function (it, i) {
            var a = document.createElement("a");
            a.className = "search-result";
            a.href = it.url;
            a.dataset.index = String(i);
            var title = document.createElement("div");
            title.className = "search-result-title";
            title.textContent = it.meta && it.meta.title ? it.meta.title : it.url;
            var meta = document.createElement("div");
            meta.className = "search-result-meta";
            meta.textContent = moduleLabel(it.url) + " · " + it.url;
            a.appendChild(title);
            a.appendChild(meta);
            if (it.excerpt) {
              var ex = document.createElement("div");
              ex.className = "search-result-excerpt";
              ex.innerHTML = it.excerpt;
              a.appendChild(ex);
            }
            a.addEventListener("click", function () { hide(); });
            panel.appendChild(a);
          });
          panel.hidden = false;
        }
        function setActive(i) {
          var nodes = panel.querySelectorAll(".search-result");
          nodes.forEach(function (n, k) {
            n.classList.toggle("active", k === i);
          });
          active = i;
        }
        function openActive() {
          if (active >= 0 && items[active]) {
            window.location.href = items[active].url;
            hide();
            return true;
          }
          return false;
        }
        input.addEventListener("input", function () {
          var q = input.value.trim();
          if (timer) clearTimeout(timer);
          if (q.length < 2) { hide(); return; }
          timer = setTimeout(function () {
            loadPagefind().then(function (api) {
              if (!api) return;
              api.search(q).then(function (res) {
                var results = res && res.results ? res.results : [];
                Promise.all(results.slice(0, 8).map(function (r) { return r.data(); })).then(render);
              });
            });
          }, 200);
        });
        input.addEventListener("keydown", function (e) {
          if (panel.hidden) return;
          var n = panel.querySelectorAll(".search-result").length;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive(active + 1 < n ? active + 1 : 0);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive(active - 1 >= 0 ? active - 1 : n - 1);
          } else if (e.key === "Enter") {
            if (openActive()) e.preventDefault();
          } else if (e.key === "Escape") {
            hide();
          }
        });
        document.addEventListener("click", function (e) {
          if (!root.contains(e.target)) hide();
        });
        if (form) {
          form.addEventListener("submit", function (e) {
            if (openActive()) e.preventDefault();
          });
        }
      })();
    </script> <script>
      // 移动端侧栏抽屉交互
      (function () {
        var toggle = document.getElementById("sidebar-toggle");
        var closeBtn = document.getElementById("sidebar-close");
        var backdrop = document.getElementById("sidebar-backdrop");
        var sidebar = document.querySelector(".sidebar");
        if (!toggle || !sidebar) return;

        function closeSidebar() {
          document.body.classList.remove("drawer-open");
          toggle.setAttribute("aria-expanded", "false");
        }

        function openSidebar() {
          document.body.classList.add("drawer-open");
          toggle.setAttribute("aria-expanded", "true");
        }

        toggle.addEventListener("click", function (e) {
          e.stopPropagation();
          var isOpen = document.body.classList.contains("drawer-open");
          if (isOpen) {
            closeSidebar();
          } else {
            openSidebar();
          }
        });

        if (closeBtn) {
          closeBtn.addEventListener("click", closeSidebar);
        }

        if (backdrop) {
          backdrop.addEventListener("click", closeSidebar);
        }

        sidebar.addEventListener("click", function (e) {
          if (e.target.closest("a")) {
            closeSidebar();
          }
        });

        window.addEventListener("keydown", function (e) {
          if (e.key === "Escape" && document.body.classList.contains("drawer-open")) {
            closeSidebar();
          }
        });
      })();
    </script> <!-- Cloudflare Pages Analytics --><script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "37937c62be3346a7be207321f799d560"}'></script><!-- Cloudflare Pages Analytics --></body> </html>