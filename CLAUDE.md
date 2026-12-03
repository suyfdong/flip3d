@AGENTS.md

# Flip3D — Developer Context

3D file converter / viewer / repair tools。**100% 客户端处理**（three.js + WASM），免费、无登录、无上传。错位 convert3d.org 主对标，差异化在 **3D 打印兼容性 + 工程参考表 + iframe 嵌入**。

---

## 必读约束（不要违反）

1. **`dev` 命令必须保留 `--webpack`** —— Next.js 16 Turbopack 有 bug。修改 `package.json` scripts 时不要去掉这个 flag。
2. **客户端处理优先** —— 任何文件处理都在浏览器跑（three.js / WASM）。**不要**写文件上传服务器的逻辑。
3. **短 URL**：转换页用 `/step-to-stl`（< 30 字符），不要 `/convert/file/step/to/stl` 长 URL。
4. **不做"什么是 X"科普内容** —— AI Overviews 会抢答（参考 CADExchanger -70% 案例）。工具操作型内容才做。
5. **不做机器翻译多语言** —— 第一年只英文。30K+ traffic 后再考虑扩。
6. **`<html>` 上保留 `suppressHydrationWarning`** —— 兼容沉浸式翻译等浏览器扩展。

---

## 架构

```
app/
├── layout.tsx           根布局：<html><body>{children}</body></html> + GA + WebSite JSON-LD
├── (site)/              route group：带 SiteHeader/Footer 的所有正常页面
│   ├── layout.tsx       注入 chrome
│   ├── page.tsx         首页
│   ├── (converters)/    50 个 X-to-Y/page.tsx（复用 ConverterPage 模板，含 usdz-to-* / wrl-to-*）
│   ├── converters/      目录 hub（矩阵 + 分区，从 lib/seo.ts 常量生成）
│   ├── tools/           差异化工具：bambu-3mf-to-prusa, prusa-3mf-to-bambu,
│   │                                 gcode-simulator, stl-repair,
│   │                                 print-checker, stl-editor
│   ├── *-viewer/        12 个 viewer 页（复用 ViewerTool，root-level 短 URL，含 usdz / wrl）
│   ├── *-to-dxf/ dxf-*  2D/DXF 管线 9 页（含 svg-to-dxf / dxf-to-svg，VectorConvertTool）
│   ├── stl-to-jpg/ obj-to-png/ glb-to-png/   3D→图片渲染器 3 页（RenderImageTool）
│   ├── jpeg-to-stl/ image-to-color-stl/ png-to-3mf/  image 簇新页（复用 ImageToStlTool）
│   ├── reference/       evergreen：stl-vs-obj-vs-3mf, bambu-vs-prusa, metal-gauge-chart
│   ├── embed/page.tsx   embed 主页（marketing + code generator）
│   └── about|privacy|terms/
├── embed/               chrome-less route：iframe target
│   ├── layout.tsx       极简 pass-through
│   └── stl-viewer/      接 ?url=&format=&theme= 实际嵌入页
├── opengraph-image.tsx  build-time 静态生成 1200×630 PNG
├── icon.tsx + apple-icon.tsx  品牌渐变 favicon
├── sitemap.ts + robots.ts     都 export const dynamic = "force-static"

components/   ConverterPage / ViewerTool / SeoFaqSection /
              DxfPreview / ImageToDxfTool / MeshToDxfTool / DxfToMeshTool / DxfViewerTool /
              ImageToStlTool / SvgToStlTool / PrintCheckTool / StlEditorTool /
              RenderImageTool /
              BambuPrusaTool / GcodeSimulator / StlRepairTool /
              EmbedViewer / EmbedCodeGenerator / GcodeViewer / MeshViewer /
              SiteHeader / SiteFooter / Dropzone / JsonLd

lib/
├── converters/  formats.ts (Format enum + SOURCE_ONLY) · parse.ts · export.ts
│                stats.ts · step.ts (occt-import-js dynamic) · 3mf-writer.ts
│                3mf-sanitizer.ts · 3mf-sample.ts
├── repair/      analyze.ts · repair.ts（导出 flattenToGeometry）
├── gcode/       parser.ts · stats.ts · sample.ts
├── heightmap/   image-to-mesh.ts（图像→高度场）
├── render/      framing.ts（取景/命名纯数学，Node 可测）· snapshot.ts（离屏
│               WebGLRenderer → PNG/JPG/WebP Blob，仅浏览器）
├── svg/         svg-to-mesh.ts（矢量挤出，需 DOMParser → 仅浏览器）· svg-to-polylines.ts（SVG→DXF：
│               真实尺寸 / 曲线细分 / 隐藏层过滤，纯函数部分 Node 可测）
├── dxf/         write.ts（R12 writer）· trace.ts（位图描边）· section.ts（网格截面）
│               parse.ts（DXF 读取 + BLOCKS/INSERT）· dxf-to-mesh.ts（挤出）
│               —— 全部纯数据、无 DOM，Node 可测
├── simplify/    simplify.ts（meshoptimizer 减面 / 点云抽稀，只改索引保留全部顶点属性；
│               接缝靠位置吸附防裂；Node 可测）· 页面 /tools/3d-model-compressor
├── print-check/ analyze.ts（水密/尺寸/悬垂/床位适配，纯几何）
├── edit/        transform.ts（缩放/旋转/落床，纯几何）
├── schema.ts    JSON-LD 工厂（WebSite/SoftwareApplication/FAQPage/Breadcrumb/ItemList）
├── embed-themes.ts  light/dark/paper/neon 主题色
├── analytics.ts     window.gtag 直接调用（不用 sendGAEvent）
└── seo.ts       SITE_URL + buildConverterMetadata + 全部路由分组：CONVERTER /
                 ALIAS / IMAGE / VECTOR / DXF / VIEWER / RENDER / TOOL / REFERENCE /
                 HUB / LEGAL。**新页必须注册进对应分组** —— sitemap 和
                 /converters 目录都从这里生成，漏注册＝孤儿页

public/
├── _headers           Cloudflare Pages：opengraph-image / icon / wasm 的 Content-Type
└── wasm/occt-import-js.wasm  7.3MB，lazy-load
```

**关键决策**：
- App Router；`params/searchParams` 是 **Promise**（Next.js 15+）必须 `await`
- 客户端组件 `"use client"`；three.js / WASM 用 `dynamic import` + `ssr: false`
- **Route group `(site)`** vs **`embed/`**：embed 是 chrome-less iframe target，logo/footer 不该出现
- **SiteHeader logo 用 `<a href="/">`** 不用 `<Link>`：full reload 强制释放 WebGL context，避免页面切换后旧 viewer 残留 GPU 资源造成卡顿
- **THREE.Object3D 必须 dispose**：所有持有 object state 的组件加 `useEffect(() => () => disposeObject(object), [object])`，否则切页累积内存爆炸
- **Dropzone** 是受控组件：文件 → ArrayBuffer → 父组件 state → Viewer 消费
- **MeshViewer props**：`object` + `compact?`（embed 模式去 border/min-h/stats）+ `theme?`（4 主题）
- **SOURCE_ONLY_FORMATS** = `{step, iges, fbx, dae, usdz, wrl}`（usdz 用 three 的 USDLoader，含 USDC 二进制；贴图在 parse 之后异步解码，`parse.ts` 里 `waitForTextures` 等它们，否则导出 GLB 丢贴图。wrl 只收 VRML 2.0；KiCad 库模型单位是 0.1 英寸）：能 parse 不能 export；ConverterPage 自动隐藏 sample 按钮、reverse link 改指首页
- **JSON-LD** 用 `<JsonLd data={...}>` 组件注入到任何页面（client/server 都可）；root layout 已注入 WebSite schema，每页加自己的

---

## 开发命令

```bash
npm install          # 依赖安装
npm run dev          # dev server（webpack 模式，默认 3000）
npm run dev -- -p 3030   # 指定端口
npm run build        # production build（Turbopack，没问题）
npm start            # 生产模式启动
npx tsc --noEmit     # TS 检查
```

---

## 品牌 / UI 规范

**配色**（不要再用紫色 indigo / violet）：
- 主渐变：`from-blue-500 to-cyan-500`
- 强调文字：`text-blue-600 dark:text-blue-400`
- Hover 边框：`hover:border-blue-400 dark:hover:border-blue-700`
- STL mesh 颜色：`0x3b82f6`（blue-500 hex）
- 中性色：`zinc-*` 系列

**字体**：Geist Sans / Geist Mono（Next 默认 Vercel 字体）

**文案口吻**：
- 简洁、动词开头："Flip your 3D files."、"Drop your file here"
- 强调"Free / Local / No signup" —— 这是 LLM 推荐三要素
- 不堆营销词，不用 "revolutionary / cutting-edge / best-in-class"
- 状态诚实：未上线功能标 "Coming W2-W6"，不说谎

**版式**：
- 容器宽度：`max-w-6xl mx-auto px-6`
- 区块间距：`py-16`，区块用 `border-t border-zinc-200 dark:border-zinc-800` 分隔
- Hero `pt-16 pb-12`

---

## SEO 约定

- **每个新页面**必须 export `metadata`（Server Component）或继承 layout 的 default
- **标题模板**：`"<Action> - Free Online <X> to <Y> Converter | No Signup Required"`
  - 例：`"STEP to STL Converter — Free Online | No Signup Required"`
- **URL 模板**：扁平 `/{from}-to-{to}`，全小写，连字符分隔
- **客户端 page 不能 export metadata** —— 用 server wrapper 或继承 layout
- 所有页面：title / description / canonical / og / twitter 必须齐全
- Internal links 用 `<Link>` 不用 `<a>`
- **新页必须注册进 `lib/seo.ts` 的路由分组**（否则不进 sitemap、不进 `/converters` 目录 = 孤儿页），并在页脚给个入口
- **筛关键词一律看 US 量**（第一年只做英文）；**先剔意图污染**再算簇总量；**KD 异常低+量异常大+竞品 CSV 零命中 = 同形词**，看 Questions 栏验证语义
- **名词形态 vs 动词形态要分开查排名**：`X to Y` 常被头部占死，但 `convert X to Y` / `how to convert X to Y` 经常无人占（`how to convert 3mf to stl` KD8）。`ConverterPage` 已自动给精简页生成动词形态 FAQ
- **别名页只给"真实存在的另一个扩展名"**（`.stp` vs `.step`、`.gltf` vs `.glb`）。**错拼 / 语序变体不建独立 URL** —— 2026-08-04 实测：`mf3 to stl`(720) 是 imagetostl 用规范页 `/3mf/to/stl` 排 #1、`step in stl`(1000) 用 `/step/to/stl` 排 #2，没有赢家靠错拼 URL。这类词写进规范页的 FAQ/about（且必须是**真回答**，不是塞词）

---

## Embed 分发线（2026-10-08 修正）

- **iframe `src` 不是反链**，角标链接在我们自己的 noindex 页里是自链。真反链只能来自宿主页的 `<a>` —— 生成器默认附带一行 credit `<p>3D viewer by <a href="https://flip3d.app/">Flip3D</a></p>`（可勾掉）。
- 角标是**功能入口**不是 logo：模型加载成功后显示「Open in Flip3D」，指向 `/{fmt}-viewer/?url=<model>&utm_source=embed&utm_medium=iframe&utm_campaign=open_viewer`（`lib/viewer-url.ts`）。加载失败才回退 "Powered by"。依据：Mayako 页 30 天 2,400 次 iframe 加载、旧 logo 角标 0 点击。
- **`?url=` 贯穿整条工具链**：viewer 页、`/tools/stl-repair/`、`/tools/print-checker/`、40 个转换页都挂了 `components/UrlParamLoader.tsx`（Suspense 内读 searchParams —— 静态导出必须有边界；handler 存 ref，effect 只依赖 url）。viewer 页从 URL 加载后，「Do more with this file」链接用 `withModelUrl()` 把 `?url=` 传给下一个工具，用户不用重新下载再拖。宿主需允许 CORS。新工具页接入 = 三行：import + `<UrlParamLoader onLoaded={(b,n)=>handleFile(b,n,"url")} …/>`。
- **GA4 在跨站 iframe 里一条 hit 都不发**（实测 gtag 加载、dataLayer 正常、但零网络调用），embed 曝光量只能看 **Cloudflare Web Analytics**（账号级 → Visits → Referers / Paths），角标点击看 GA4 `embed / iframe`。
- `.github/workflows/uptime.yml` 每 30 分钟 curl **flip3d.pages.dev**（原始域名，不过 Bot Fight Mode）的首页 / embed 页 / stl-viewer 页 + 第一个 JS chunk，失败 GitHub 发邮件；另以 warning 监控 Mayako 文件的 CORS 头。边缘层（flip3d.app）用真实 headless Chromium 检查 embed 页真的渲染出 canvas + 角标；GitHub runner 是 Azure IP 会被「Challenge suspicious user agents」规则质询，所以请求带 `x-flip3d-uptime` 密钥头（GitHub Secret `UPTIME_TOKEN`），Cloudflare 第 1 条规则「Skip WAF for uptime check」按该头放行。**密钥头只能加在 flip3d.app 的请求上**（context 级 extraHTTPHeaders 会让跨域 fetch 的 CORS 预检失败）。runner 无 GPU，Chromium 需 SwiftShader 参数。
- `/embed/stl-viewer/` 有意 `noindex,follow`（GSC「被 noindex 排除」= 正常，别修）。
- **角标假设已判死（2026-11-10）**：`embed / iframe` 30 天仅 **6 会话**（≈0.25% 点击率、平均互动 5 秒），对比 ~2,400 次 iframe 加载。embed 只做品牌曝光，**不要再为角标做优化**；要真反链只能靠宿主页 `<a>`。
- GSC 里 `?url=&utm_*` 的 viewer URL 显示「备用网页（有适当的规范标记）」= 正常，canonical 把它们并到无参页，是设计意图，别加 noindex / robots 屏蔽。

---

## 关键参考文档

| 文档 | 用途 |
|---|---|
| `../RESEARCH.md` | 10 家对标完整数据（1,775 行）|
| `../STRATEGY.md` | 38 条 SEO/产品洞察沉淀 |
| `../PROPOSAL.md` | 融合方案战略立意 |
| `../PLAN.md` | 12 周按周任务表 |
| `../progress.md` | 每日进度 · **「关键词 → 页面」总表**（做 SEO 前先看它）· **15 条筛词框架** |
| `../调研semrush竞品keyword/` | 竞品 Semrush CSV。**裁决任何关键词前先回这里交叉验证**，不看截图下结论 |
| `node_modules/next/dist/docs/` | Next.js 16 官方文档（必读，跟训练数据不同）|

---

## 已知踩坑

- **不要直接在 client component 里 export metadata** —— Next.js 编译会报错；用 server wrapper 包一层
- **three.js 必须 dynamic import** —— SSR 会因 `window` 未定义而崩
- **`@/*` import alias** 指向项目根（不是 `src/*`，因为我们用 `--no-src-dir`）
- **Tailwind v4 用 `@import "tailwindcss"`** —— 不是 v3 的 `@tailwind base/components/utilities`

---

## 已知踩坑（补充）

- **`output: "export"` 模式下 `app/sitemap.ts` / `robots.ts` / `opengraph-image.tsx` / `icon.tsx` 必须 export `const dynamic = "force-static"`**，否则 build 报错
- **Cloudflare Pages 对无扩展名文件（opengraph-image / icon）需要 `_headers` 强制 Content-Type**，否则浏览器/社交平台不认
- **GA 自定义事件不要用 `@next/third-parties` 的 `sendGAEvent`**，flaky；直接 `window.gtag('event', name, params)`
- **Next.js `<Link>` 在 static export + trailingSlash 下偶有客户端导航 stuck**：关键入口（logo）用 `<a>` 强制 reload 更可靠
- **occt-import-js 7.3 MB WASM**：lazy 通过 `dynamic import` 在 step.ts 加载，并通过 `locateFile` 指向 `/wasm/occt-import-js.wasm`
- **Satori (OG image) 多子节点 div 必须显式 `display: flex/none/contents`**，否则 build 报 "Expected explicit display"

## 当前状态速查（2026-12-03 更新 · 下次先读 `../progress.md` 末尾「变现重启」）

- ✅ 变现基建：广告/联盟 ID 全在 `lib/monetization.ts`。**约束**：embed iframe 永不出广告；Adsterra 只做 Banner fallback、不接 Popunder/Social Bar/Direct Link；广告位每页最多 1 个、在工具下方；联盟链接必须带 `rel="sponsored"` + 披露。AdSense 曾因低价值内容被拒，Awin 已拒；当前广告与 Waffo 计划见 progress.md。
- ✅ `/image-to-multicolor-3mf/`：图片减色、逐色轮廓、封闭分件、底座/钥匙扣孔、标准 3MF basematerials、逐色 STL ZIP、SVG/DXF。核心在 `lib/multicolor/`，页面 `components/Multicolor3mfTool.tsx`。2026-12-03 已加入 Waffo 匿名一次性结账、Raw Webhook 验签、KV 权益、退款撤销、订单找回和 IndexedDB 任务恢复（`functions/api/` + `lib/pro/`），新增 `/pricing/`。**线上默认仍是免费 Early Access**；只有 Pages 配齐 KV、Waffo 凭据、商品价格且 `PRO_MULTICOLOR_ENABLED=true` 才开启付费墙。真实 Waffo Test Mode 已完成测试卡支付、CLI Raw Webhook 验签（200）、重放、订单找回、普通刷新恢复及退款撤销；生产审核/发布与微信/支付宝真实验收未做。真实下载包另做 27 项解析与几何检查；多色管线修复角点接触和星形孔三角化缺面，并在导出前强制检查 manifold/degenerate。OrcaSlicer 2.5.3 已验证 3 部件导入及真实切片；独立 CLI 多耗材分配未验证，页面仍要求用户核对 AMS。sitemap **109 URLs**。

- ✅ 10/15 起 viewer 按搜索意图重做（详见下方「Viewer 要点」），新增 `/stl-to-svg/`，首页 → viewer 带文件跳转。
- ✅ Node 测试：`npx tsx scripts/{dxf,print-check,stl-editor,render,3mf-meta,heightmap,vector,simplify,gcode,multicolor,pro}-test.mts`（dxf 118 · vector 28 · simplify 26 · gcode 16 · multicolor 32 · pro 33 · 其余见各脚本）。**three 类型判断用 `isMesh` / `isPoints` / `isLineCurve` 等鸭子类型，别用 `instanceof`**（tsx 下会加载两份 three，instanceof 失效）。真实样本在 `.tmp-e2e/`（gitignored）：`pouring-cat.3mf`（MakerWorld 7 色涂色）、`bambu-*.3mf`、`f3d/Cube02ProfileMini.3mf`、`scan-pointcloud.ply` / `splat.ply` / `color-mesh.ply`、`as1_pe_203.stp`。
- 分发由用户用自己账号发（dev.to / GitHub / Stack Exchange），我负责找帖子、核实、起草，草稿放 `../launch/`。**Reddit、付费目录不碰。回复要短，2–4 句，先读楼上再写，不复述已有内容；SE 回答必须写 disclosure。**

### Viewer 要点（2026-10-15 加）

- **3MF**：Bambu 生产扩展先 `flattenProduction3MF`（复用 `3mf-sanitizer.ts`）再交给 ThreeMFLoader。`lib/converters/3mf-meta.ts` 读软件/打印机/单位/盘/对象→耗材槽/耗材色/缩略图；`3mf-paint.ts` 解 `paint_color` / `slic3rpe:mmu_segmentation`（TriangleSelector 序列化，**从末尾倒读**，每个三角取主导状态），按三角数 + 首顶点匹配网格后写顶点色。
- **颜色保留**：`userData.keepColor` 的网格不被主题染色。只有 glTF 默认材质（未命名白色 metalness 1）、无色 STL/OBJ 才用品牌蓝。GLB 有 PBR 时加 RoomEnvironment 环境光，内置动画只在 viewer 页播放。
- **PLY**：没有面就按点云渲染（`THREE.Points`）；高斯泼溅取 SH DC 系数（`f_dc_*`）上色，只是预览，不是完整的泼溅渲染。点云导出 STL/3MF 或修复时，`assertHasSurface` 会给出明确报错。
- **Z-up**：3MF/STL 和浮雕/SVG/DXF 挤出模型 `userData.upAxis="z"`，显示时只在包装 Group 上转 -90°X；STEP/IGES 保持文件坐标系，提供「Flip upright」切换。**导出、修复、打印检查一律走 `inOwnFrame`（先从父节点摘下来再算）**，否则导出的坐标会被旋转。
- **取景**用外接球（`MeshViewer.fitCamera`），算之前先 `updateMatrixWorld(true)`。
- **首页 → viewer**：`lib/file-handoff.ts` 用 IndexedDB 暂存文件（sessionStorage 装不下大 3MF/STEP，最长 10 分钟，读一次即删）；viewer 读到 `?handoff=1` 自动打开，GA4 记 `input_method=handoff`。
- 侧栏 `ModelInfoPanel`：3MF 信息、PLY 文件头、零件树（隐藏 / 只看此零件）。**只有专门的 viewer 页才有**，首页和转换页没有。
- **测量**（`MeshViewer` 的 `measure` prop，2026-11-10 扩三种模式）：`distance` 2 点直距 + ΔXYZ · `angle` 先点角点再点两臂（角点在**第一次点击**）· `circle` 3 点定圆 → 孔径/半径 + 蓝色圆心 + 拟合圆环。纯数学在 `lib/measure/geometry.ts`（无 three、Node 可测，`npx tsx scripts/measure-test.mts` 29 条）；`circleFromThreePoints` 近共线返回 null，UI 提示"三点几乎在一条线上"，不硬给一个巨大半径。GA `viewer_tool` 的 tool 值 = `section` / `measure` / `angle` / `circle`（distance 沿用 `measure` 保持序列连续）。
- **剖切**（`MeshViewer` 的 `section` prop，2026-11-02）：一个 `THREE.Plane` 挂到所有材质的 `clippingPlanes` + `renderer.localClippingEnabled`；截面用 BackSide 红色 MeshBasicMaterial 的"盖子"网格显示为实心。**盖子放在独立的 scene group 里，每帧从源网格同步 matrixWorld/可见性，不挂进模型树**（否则零件列表、隐藏/只看、导出都会把它们当成零件）。轴向和读数都用文件自身坐标系（`boxInParentFrame`，经过显示包装层换算），3MF 的 Z 轴朝上也正确。测量会跳过被切掉的一侧；点到盖子上时用 `ray.intersectPlane` 落到剖切面上。DoubleSide 材质在剖切期间临时改成 FrontSide，关闭时还原。
- **点云**：泼溅 PLY 读入时丢掉 alpha<0.1 的点（logit 空间比较）；纯点云取景用中位数中心 + 95 分位半径，但仅在明显比外接球紧的时候才用（干净的扫描保持精确取景）。

## 状态速查（2026-08-20 Day 12，历史）

- ✅ 9 源格式 / 5 目标格式 / **40 个 converter landing** + 别名页（`/stp-to-stl` `/gltf-to-obj`）
- ✅ **`/converters` 目录 hub** —— 9×5 矩阵链到全部 40 转换页 + 各分区；从 `lib/seo.ts` 常量生成，加新路由自动进目录
- ✅ **Image→STL / Lithophane**（image/png/jpg/photo/picture-to-stl + lithophane-generator，另有 →obj 三页）。核心 `lib/heightmap/image-to-mesh.ts`
- ✅ **SVG→STL**（`/svg-to-stl`）—— 矢量挤出管线。核心 `lib/svg/svg-to-mesh.ts`
- ✅ **10 个 viewer 页**：stl/obj/fbx/ply/glb/3mf + step/stp/iges/dae（CAD 四个走 occt）。全部复用 `components/ViewerTool.tsx`，零新引擎代码
- ✅ **2D / DXF 管线**（7 页）：jpg/png/image→dxf（位图描边）· stl/step→dxf（截面 + 3DFACE）· dxf→stl（挤出）· `/dxf-viewer`。核心 `lib/dxf/*`，见下方要点
- ✅ 6 差异化工具：Bambu↔Prusa 3MF · G-code Simulator · STL Repair · **3D Print Checker** · **STL Editor** · iframe Embed v2（4 主题）
- ✅ **3D→图片渲染器**（`/stl-to-jpg` `/obj-to-png` `/glb-to-png`）—— 离屏 WebGL 出图，见下方要点
- ✅ **彩色浮雕**（`/image-to-color-stl`）—— 高度图 + 顶点色 → PLY/GLB，见下方要点
- ✅ 3 reference · 3 legal · sitemap **90 URLs** · GA4 + GSC + 5 种 JSON-LD schema（+ ItemList）
- ✅ Cloudflare Pages auto-deploy（push main → 2-3 分钟生效）
- ✅ Node 测试 **179/179**：`scripts/{dxf,print-check,stl-editor,render}-test.mts`，用 `npx tsx scripts/X-test.mts` 跑
- ⏳ 待办清单见 `../progress.md` 末尾。GSC 新页已全部提交/收录；仅 DXF 批的 canvas 滑块交互待真机
- ✅ **WebGL 已不是验证盲区**：本地静态产物 + playwright 拿得到真 GPU，可端到端验渲染/导出（套路见下节）。老约束只对线上 WAF 成立
- ⚠️ **真瓶颈是分发不是功能**（Day 6/7/8/10/12 反复确认）。再加页前先问一句是否该转分发轨。

### 顶点色 / 彩色浮雕要点（2026-08-20 Day 12 加）

- **⚠️ `color` 属性必须存线性空间**：`PLYExporter` 和 `GLTFExporter` 写文件时都会做 working→sRGB 转换。存 sRGB 会把传递曲线**做两遍**，颜色发灰。`image-to-mesh.ts` 里有 256 项 `SRGB_TO_LINEAR` LUT 做一次性转换。
  - **回归判据**：用 `#808080` 测。正确 = 导出 PLY 里读回精确 `128`；多做一次 ≈55；少做一次 ≈186。
- 底面网格**复用顶面颜色**，让侧壁读作实色边而非渐隐到黑。
- 材质开 `vertexColors` 时基色必须设 **白色**（否则品牌蓝会乘进顶点色）。
- **STL/OBJ/3MF 没有顶点色**：UI 在开启彩色时把导出目标限制为 **PLY / GLB** 并说明原因，不静默丢色。3MF writer 已支持对象名、标准 basematerials 和 filament slot，供多色分件使用；这不同于逐顶点色，也不等于知道用户 AMS 里实际插了哪卷耗材。
- `ImageToStlTool` 的 `targetFormat` 已扩到 `stl|obj|3mf|glb`；`defaultKeepColor` 供 `/image-to-color-stl` 落地页默认开启。

### 转换页基线 FAQ 机制（2026-08-20 Day 12 加）

- `ConverterPage` 的 `buildBaselineFaq()` 给**没传 `content.faq` 的 31 个精简页**自动生成动词形态 FAQ（`How do I convert X to Y?` / `Is there a free X to Y converter…` / `Can I convert X to Y online…`），source-only 源格式多一条「为什么不能反向转」。
- **11 个富内容页跳过基线**（它们在路由里自己注入 `faqPageSchema`）—— 否则同页会有两份 FAQPage schema。改动前先跑：`grep -o '"@type":"FAQPage"' out/<page>/index.html | wc -l` 应恒为 **1**。
- **为什么做动词形态**：CSV 实测名词形态（`obj to stl`）被 convert3d 占死 #1-#2，但动词形态（`convert obj to stl` **KD13**、`how to convert 3mf to stl` **KD8**）无人认真做。详见 `../progress.md` 的「关键词 → 页面 总表」。

### `SeoFaqSection` 的 `steps` 段（2026-08-20 Day 12 加）

工具页专用的编号操作段（`stepsTitle` + `steps[]`）。用于问题形态占绝对多数的簇（如 STL 编辑器簇 Questions 126 个 / 3.2K）。**必须是本工具的真实操作步骤，不是「什么是 X」科普** —— 后者撞 CLAUDE.md #4。

### 3D→图片渲染管线要点（2026-08-20 加）

- **第四条非 mesh 管线**，输出是**光栅图片不是几何**。每页都写明「渲染不是转格式，图片转不回模型」。
- **不要复用 `MeshViewer` 的 renderer 去 `toDataURL/toBlob`** —— 它没开 `preserveDrawingBuffer`，多数驱动上读回来是空帧。`lib/render/snapshot.ts` 每次新建一个带 `preserveDrawingBuffer: true` 的离屏 `WebGLRenderer`，顺带让输出分辨率脱离视口尺寸（`setPixelRatio(1)` + `setSize(w,h,false)` = 精确像素）。
- **⚠️ `scene.add(object)` 会改父节点** —— Object3D 只能有一个 parent，把预览里的对象加进离屏场景 = 从 MeshViewer 场景里摘走，渲一次预览就空了。必须存 `originalParent` 并在 `finally` 里放回（截图实测抓到过这个 bug）。
- **取景用外接球不用包围盒**：`fitDistance` 按 `r/sin(min(halfV,halfH))`，旋转无关，所以四个视角比例一致；**竖屏（aspect<1）时水平半角才是约束**，只按垂直 fov 算会裁掉两边。
- **JPG 无 alpha**：选透明会静默编码成黑底 → UI 里禁用该按钮 + 给原因，`snapshot.ts` 里再兜一层回落白底。
- 纯数学/命名在 `framing.ts`（无 three 无 DOM，Node 测 45 条）；WebGL 部分在 `snapshot.ts`。

**无头验证 WebGL 是可行的（推翻旧约束）**：`npm run build` → `npx serve out`（**不要加 `-s`**，SPA fallback 会让所有路径返回首页）→ playwright 拿到的是真 GPU（ANGLE Metal）。套路：hook `URL.createObjectURL` + `HTMLAnchorElement.prototype.click` 截下 download 的 Blob，再 `createImageBitmap` 解回像素统计（模型像素占比 / alpha 分布 / 视角间像素哈希差异）验证不是空帧。文件上传走 `browser_file_upload`，**文件必须放在仓库根内**（MCP 有 allowed roots 限制）。

### DXF / 2D 管线要点（2026-08-04 加）

- **第三条非 mesh 管线**。`lib/dxf/*` 全部**纯数据、无 DOM、无 three.js 依赖**（`dxf-to-mesh.ts` 除外，它建 THREE.Shape），所以能在 Node 全流程单测 —— 跟 SVG 管线只能在浏览器跑相反。
- **写 R12(AC1009) + POLYLINE，不要 LWPOLYLINE**：后者是 R14+，老激光/CAM 软件会拒。3DFACE 用来装三角面（四角重复第 3 点 = 三角形）。
- **描边**（`trace.ts`）：Otsu 自动阈值 → 沿像素边界 crack-following（**墨保持在左侧** ⇒ 外轮廓自动 CCW、孔 CW）→ RDP 简化 → 杂点过滤。对角鞍点按"右转优先"，保证 8 连通的墨不被拆成两个环。
- **截面**（`section.ts`）踩坑：三角形与平面相交产生的线段**方向不保证一致**（取决于平面切到哪两条边），所以链接必须**方向无关**（两端都建索引、需要时翻转），否则立方体截面会碎成开链。取向最后按嵌套深度用面积符号修。
- **解析**（`parse.ts`）：必须展开 **BLOCKS/INSERT**（含位置/缩放/旋转），否则大量真实图纸解析成空。不支持的实体计数上报，不静默丢。
- **诚信边界**（每页都写明）：描边是阈值折线非曲线拟合矢量图 · mesh→DXF 必须选平面（给真实截面非投影糊影）· DXF→mesh 厚度由用户给 · 不闭合轮廓画琥珀色排除、不偷偷焊上 · STEP→DXF 圆孔是多边形非 CIRCLE 实体（先三角化了）。
- 验证套路可复用：`scripts/dxf-test.mts` 有**往返测试**（立方体→截面→写 DXF→解析→挤出，用 `analyzePrintReadiness` 验水密+体积），另用第三方 `dxf-parser` 独立读回做交叉校验（装 scratchpad，**没进项目依赖**）。

### SVG→STL 管线要点（2026-05-29 加）

- **第二条非 mesh 管线**（第一条是 image heightmap）：`lib/svg/svg-to-mesh.ts` 用 `SVGLoader.parse`（**依赖 DOMParser → 仅浏览器**，不能在 Node 跑全流程）+ `SVGLoader.createShapes`（自动处理孔洞/fill-rule）+ `ExtrudeGeometry`。
- **Y 轴翻转**：SVG y 向下，挤出后 `geo.scale(1,-1,1)` 翻正 → 翻转会反转缠绕方向（法线朝内）→ 用 **signedVolume<0 则 reverseWinding** 修回外向（已 Node 验证：带孔方框 0 边界边、0 non-manifold、体积转正）。
- **单位深度技巧**：先 `depth:1` 挤出，再 `scale(xy, xy, depthMM)`，让厚度精确不受 SVG 自身坐标尺度影响。
- **可选 base plate**：`baseMM>0` 时 merge 一块 Box 在底部把分离的多片连成一体（切片软件按 union 处理重叠体）。`mergeGeometries` 要求都 non-indexed → Box 先 `.toNonIndexed()`。
- **诚实边界**：stroke/outline-only SVG 无填充面 → 抛友好错误，不输出空 mesh。
- 路由注册在 `lib/seo.ts` 的 `VECTOR_ROUTES`（独立分组，非 CONVERTER_ROUTES）。

### 转换页 SEO 富内容机制（2026-05-27 加）

- `ConverterPage` 有可选 `content` prop（`ConverterContent`：`lede / aboutTitle / about[] / faq[] / related[] / fromLabel`）。**默认转换页不传，保持精简**；头部大词页传入数据驱动内容 + 在 route 里注入 FAQPage/Breadcrumb JSON-LD。
- 已套用：`3mf-to-stl` · `obj-to-stl` · `step-to-stl` · `stl-to-obj`。内容词簇来自 Semrush（convert3d/imagetostl/fabconvert 三站 CSV 分析）。
- **扩展名别名页**：`fromLabel` 覆盖 + `lib/seo.ts` 的 `ALIAS_ROUTES` → 如 `/stp-to-stl`（解析为 step，但 H1/canonical 独立，吃 `stp to stl` 1600 vol）。`IMAGE_ROUTES` 同理收录图像页到 sitemap。
- ❌ **stl→step 已评估，不做**：mesh→B-rep 信息论上不可逆，只能输出 faceted「假」STEP，违背诚信红线。详见 `../progress.md` Day 6。

更新进度时改 `../progress.md`。
