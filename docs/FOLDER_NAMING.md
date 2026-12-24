# 文件夹命名规则与电影合集调研（v1.2）

## 本插件规则

文件夹名以内部规范后的媒体文件名为基准：

- **电影 / 单部电影的文件夹**：与规范文件名完全相同，仅去掉扩展名。
  例：`爱情万岁.Vive.L'Amour.1994.1080p.BluRay.H264.AC3-CMCT.mkv`
  → 文件夹 `爱情万岁.Vive.L'Amour.1994.1080p.BluRay.H264.AC3-CMCT`
- **电视剧单季文件夹**：与剧集规范文件名相同，去掉集号但保留季号 `Sxx`。
  例：`爱情公寓.iPartment.2009.S01E01.2160p.WEB-DL.H265.AAC-LeagueWEB.mkv`
  → 文件夹 `爱情公寓.iPartment.2009.S01.2160p.WEB-DL.H265.AAC-LeagueWEB`
- **电视剧跨季文件夹**：在单季基础上再去掉季号。
  例：同剧跨 S01/S02 的目录
  → 文件夹 `爱情公寓.iPartment.2009.2160p.WEB-DL.H265.AAC-LeagueWEB`
- **多部不同电影的合集目录**：检测到内部有两部及以上不同电影（按 TMDB/媒体 ID 或片名区分）时，
  默认**保留原目录名**，不自动套用第一部电影的名字；预览中标记「合集目录」，
  仍允许用户手动填写新文件夹名。
- 文件夹名随批次同步：对电视剧应用 `TMDB ID` / 剧集组 / 输出季 / 共享原文件名信息后，
  会从每集生成候选目录名，选出现次数最多的完整名称，同票按预览顺序取第一个。输出统一季时保留 `Sxx`，输出跨季时去掉 `Sxx`。

纯函数：`naming.build_folder_name_from_file`、`naming.build_folder_name_for_items`。

## 电影合集目录调研

结论：**电影合集目录没有统一、强制的媒体服务器命名规范**。主流服务器把“合集/系列”当作元数据或虚拟集合管理，
单部电影仍推荐各自独立文件夹。

- **Plex**：官方电影命名文档要求单个电影放在自己的文件夹，文件夹名与电影命名一致（`MovieName (release year)`）；
  多版本/多个剪辑也按同一电影文件夹加版本标签。Collections（合集）官方文档是在库内通过 Collection 标签、
  Smart Collection 或 TMDb 自动合集生成，不是要求把多部电影视频放进同一目录。
  来源：[Plex 电影命名](https://support.plex.tv/articles/naming-and-organizing-your-movie-media-files/)、
  [Plex Collections](https://support.plex.tv/articles/201273953-collections/)
- **Jellyfin**：官方文档要求每部电影独立文件夹，目录格式 `Movie Name (year) [metadata provider id]`，
  视频文件名与目录相同；合集是库内 Box Set/Collection 元数据能力，官方电影组织文档没有规定合集父目录名字。
  来源：[Jellyfin Movies](https://jellyfin.org/docs/general/server/media/movies/)、
  [Jellyfin 官方 TMDb Box Sets 插件](https://jellyfin.org/docs/general/server/plugins/)（自动按 TMDb 合集创建 box set）
- **Kodi**：官方电影命名是 `Movie Name (Year)`，电影文件和电影文件夹都按此命名；
  Movie Set 通过 NFO 的 set 信息/影片集合管理，电影集合的本地 artwork 放在单独的 Movie Set Information Folder
  （且不应放在电影源目录内），这不是一个“把多部影片文件夹装进去的合集目录”规范。
  来源：[Kodi Movies 命名](https://kodi.wiki/view/Naming_video_files/Movies)、
  [Kodi Movie Set Information Folder](https://kodi.wiki/view/Movie_set_information_folder)
- **Radarr / TRaSH Guides**：推荐命名方案分别配置 Movie Format 和 Movie Folder Format（按单部电影生成），
  用于识别版本、来源、制作组等；未把“电影系列/合集父目录”定义为标准命名项。
  来源：[TRaSH Guides Radarr Recommended Naming Scheme](https://trash-guides.info/Radarr/Radarr-recommended-naming-scheme/)

社区工具存在可选做法：例如按 Radarr/Filebot 的 `{collection}` 建合集目录、Emby/TMM 为电影集合使用
`[boxset]`/TMDB ID 风格、或者用 Kodi 的 Set 元数据目录；它们依赖具体工具、语言和资料库策略，并不是通用媒体标准。
因此本插件不猜合集名称：多电影合集默认保留原名，由用户手动命名，避免把合集误改成其中某一部电影的名字。
