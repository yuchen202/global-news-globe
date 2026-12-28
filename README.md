# 环球新闻地图 · Global News Globe

在地球仪上看全球新闻的静态网站，部署在 GitHub Pages。

## 功能

- **四菜单 + 详情页**：首页 / 快讯 / 地球 / 市场，点新闻进入详情（手机底部标签栏，平板/电脑侧边栏，含分类与地区子菜单）
- **矢量地球仪**：陆地为填充面、海岸线与国界为线（Natural Earth 公共领域边界，简化后存 `assets/world-countries.json` 本地加载），主要国家有中英文名称标注；晨昏线按真实太阳位置分隔昼夜，夜侧为深海军蓝 shading；一指滑动旋转、双指捏合或滚轮/按钮缩放（1–4 倍）、点光点预览新闻；同一国家有多条活跃新闻时，预览小窗内可翻页浏览该国新闻（按重要程度与时间排序，键盘左右箭头亦可）。地球页采用摩根士丹利配色与编辑排版（深海军蓝 #002B49、白、浅灰蓝、留白、细线、数据标注）
- **限时新闻光点**：新闻按事发地标记在地球上，普通新闻停留约 4 小时、重要新闻约 8 小时、重大新闻约 24 小时，越新越亮、临近到期淡出消失；未提及地点的新闻标在来源媒体所在地并注明「来源地」
- **时间线回放**：拖动或播放过去 24 小时，重现该时刻的光点与晨昏线
- **世界时钟与行情**：北京 / 东京 / 伦敦 / 纽约时钟，标普、纳指、恒生、日经、黄金、原油、比特币行情（红涨绿跌）
- 快讯可按重要程度、分类、地区筛选并搜索（中英文标题均可搜）
- **中英文切换**：默认中文，点「中文 / EN」分段按钮切换新闻标题、摘要与界面文案，选择会被记住

## 数据如何更新

GitHub Pages 是静态托管，本站用 GitHub Actions 每 5 分钟运行
`scripts/fetch_news.py`（GitHub 定时任务可能有数分钟延迟），并行抓取
BBC、The Guardian、Al Jazeera、DW、The New York Times、CNBC、NPR、
Bloomberg、Sky News、The Hindu、Yonhap 等约 50 家媒体、87 个频道的公开 RSS，
按规范化 URL、标题与近似标题三重去重（同一事件多家报道合并为一条，
其他媒体记在详情页「其他报道媒体」），保留最多 1000 条（48 小时内，
重要新闻优先、单家媒体上限 60 条）。按扩充的城市/国家/人物/机构词典定位
事发地坐标（无地名时以来源媒体所在地兜底并标注），做分类与重要性标注，
并把标题与摘要批量机器翻译为中文（`title_zh` / `summary_zh`，上一版译文
按条目缓存复用，只翻译新条目；主翻译引擎会过滤部分冲突/政治内容，被拒
条目在同一轮立即走备用链：Google 批量翻译 → 敏感词中性化后重试主引擎 →
MyMemory，中文标题覆盖率约 100%；单轮翻译有 3 分钟预算，未译完的先显示
英文、下一轮补译），生成 `data/news.json` 提交回仓库（数据无变化时不提交），
页面读取该 JSON 并每 5 分钟自动刷新数据、无需手动刷页面。

本站只展示新闻标题、简短摘要、来源与原文链接，不转载全文，版权归原媒体所有。

## 本地运行

```bash
python3 scripts/fetch_news.py          # 生成 data/news.json
python3 -m http.server 8000            # 打开 http://localhost:8000
```

## 部署到 GitHub Pages

仓库 Settings → Pages → Source 选择 `Deploy from a branch`，
分支选 `main`、目录选 `/ (root)`，保存后即可通过
`https://<用户名>.github.io/global-news-globe/` 访问。
Actions 定时任务会在仓库有活动后自动运行（也可在 Actions 页手动触发
`Update news data`）。

## SEO 与搜索引擎收录

- `index.html` 含中文 title / meta description、canonical、Open Graph /
  Twitter Card（分享图 `assets/og.png`，1200×630）与 JSON-LD 结构化数据
  （WebSite + WebApplication），并有 `<noscript>` 站点介绍供爬虫理解。
- `robots.txt` 允许全部抓取并指向 `sitemap.xml`（首页，hourly）。
- Bing 收录：根目录 IndexNow key 文件
  `de6159cf8e739b7fd59853f146e565c0.txt` 已就位，部署后向
  `https://api.indexnow.org/indexnow` POST 提交首页 URL（带 `keyLocation`
  指向该文件）即可主动推送；也可在 Bing Webmaster Tools 添加站点。
- Google 收录无法强制：需在 Google Search Console 用站点所有者账号添加
  URL 前缀资源、通过 HTML 标签/文件验证后提交 sitemap；之后等待抓取。
