# survivors

大厂幸存者（Tech Survivors，`0.7.0` 起；`0.4.2`–`0.6.x` 和 `.18` 以前叫「硅谷幸存者」Silicon Valley Survivors，`.19`–`0.4.1` 叫「大厂幸存者」Big Tech Survivors；`project.godot` 的 `config/name` 从 `0.13.2` 起也是「大厂幸存者」，存档目录按它定，再改名会让玩家的本地存档找不到）—— Godot 4 做的割草类 roguelike（Vampire Survivors 风）。武器全自动攻击，你只管走位、捡经验、升级三选一，躲开 Bug、会议和 Deadline，比打怪拿的分：一局 10 分钟，到点不结束、进入难得多的加班，打到倒下为止（`0.12.0` 起；`0.11.0` 到 10 分钟就结束，`0.4.1`–`0.10.11` 没有时限、比撑多久）。中英双语，电脑和手机（触屏摇杆）都能玩。

线上：<https://survivors.lab115.com>。这个目录是游戏的 Godot 工程；上一级 `apps/survivors/` 的 Dockerfile 在部署时从这里导出 Web 版并用 nginx 提供（见那里的 README）。

**游戏机制以 [`DESIGN.md`](DESIGN.md) 为准**（规则、数值、节奏、界面上该有什么，以及变更记录）。改玩法、数值或界面时，在同一次改动里更新它；下面「玩法」是简介，实现细节在后面几节。

```bash
brew install --cask godot                     # Godot 4.7
godot --path apps/survivors/game              # 直接玩
godot -e --path apps/survivors/game           # 用编辑器打开
```

## 玩法

- **操作**：WASD / 方向键 / 手柄左摇杆移动；手机按住屏幕任意处拖动（虚拟摇杆）。`0.8.10` 前还能在「设置」里打开陀螺仪、倾斜手机来走（默认关；60 天里没有一局开过，用户让去掉了）。Esc / P / 右上角按钮暂停；升级时按数字键或点卡片；暂停或结束时按 R 重开。窗口失焦会自动暂停。
- **职业**（`jobs.gd`）：`0.4.3` 起每天固定一个职业（今日局，`Daily.job()`，只看日期：每 5 天一轮、五个职业各一天，相邻两天不重复），首页显示「今日局」和今天的职业，玩家不能换，测试模式照样能点头像换；`0.4.1`–`0.4.2` 只开放程序员，更早是首页点头像换、记住上次的选择。程序员（回车键）、产品经理（激光笔）、设计师（网格线）、运维（防火墙）、数据科学家（抽样）。职业之间只差专属武器和体质：生命都是 100，打得近的（激光笔、抽样）护甲 2、移速 60，打得远的（回车键、网格线）护甲 0、移速 66，运维护甲 1、移速 63。专属武器每次升级是一对卡，两个方向二选一（比如 激光笔「更长」或「更宽」），`.35` 起两个方向各算各的等级，各能升 4 次。
- **武器**（15 把，各 5 级，分射击 / 近战 / 区域 / 召唤四类；数值和参考来源见 `DESIGN.md` 2.2）：每个职业一把专属（回车键、激光笔、网格线、防火墙、抽样），另外 10 把公共：屏保、复制粘贴、机械键盘、邮件抄送、钢笔工具、Wi-Fi 信号、云端部署、拉会、无人机、外包团队。武器格 6 个，能拿的比格子多，要取舍。武器进化（满级 + 带着对应被动，开年终奖时变成更强的形态）从 `.27` 起暂时关闭、之后重新设计，开关是 `upgrades.gd` 的 `EVOLUTION_ON`，进化表和各武器的进化形态代码都还在。
- **被动**（一局最多带 6 种，各 5 级）：加数值的有冰美式（伤害）、降噪耳机（减伤）、撸铁（生命上限）、电动滑板（移速）、双屏显示器（冷却）、人脉名片（拾取范围）、工位绿植（回血）、锦鲤（运气）；有自己玩法的有股票期权（拿到后每撑 1 分钟伤害再涨一点，越早拿越赚）、背锅侠（挨打时按受到伤害的几倍炸伤身边的怪）、降本增效（打死的怪有几率爆炸，能连环炸）、开源项目（打死怪有几率留下一个小炮台打 8 秒）、站会（每隔一阵震开并定住身边的怪）、午休（站着不动 1 秒后快速回血，头上冒 Zz）。这几个的逻辑在 `perks.gd`。
- **升级卡**：卡上除了文案，还用蓝字写出具体数字（「伤害 14 → 18 · 数量 1 → 2」，武器最多列两项；伤害和间隔已算上当前的加成，和飘出来的伤害数字对得上）。每局头两次升级保底给新武器卡（第一次至少 2 张、第二次至少 1 张），手上不到 3 把武器时新武器卡标「推荐」—— 线上数据里新手常常前几次全拿被动，只有 1 把武器，3、4 分钟就死。
- **掉落**：经验星星（蓝 / 绿 / 金按数值分档，要走近才会被吸过来，捡到才加经验；每台设备第一次掉星星时会提示一次，并在那颗星星上画一个跳动的箭头）、珍珠奶茶回 30 血、磁铁吸来全图经验；boss 打掉和升级一样给一次选卡（`0.4.0` 起；之前自动开年终奖）。
- **boss 选卡**（`0.4.0`）：boss 倒下 0.6 秒后（`Game.BOSS_PICK_DELAY`）播斜色带，然后弹出和升级一样的选卡（`Game.offer_boss_pick`），不涨职级、不触发专属武器那对卡；紧急会议室打完也一样。年终奖、红包、返聘、培训、打卡、加班申请 `0.4.0` 都删了，见 `DESIGN.md` 2.5、2.10。
- **年终奖**（`.27`–`0.3.x`，已删）：boss 倒下 0.6 秒后自动暂停开箱（`Game.BOSS_CHEST_DELAY`），宝箱越晃越快然后开盖，开出一档绩效（C / B / A / S，概率固定），按绩效和第几个 boss 发工资（`Game.FUNDING_ROUNDS` / `Game.chest_salary`，`.70` 起越后面的 boss 越多，C ¥66–188 到 S ¥666），再送一个局内升级，稀有度按绩效定（`Upgrades.chest_upgrade`：身上已有的武器和被动随机升一级，全满了才出新东西）。
- **稀有度和运气**：升级卡（含 boss 的选卡）都有稀有度（普通白 / 优秀绿 / 稀有蓝 / 史诗紫 / 传说橙，`upgrades.gd` 的 `RARITIES`），等级照常 +1，越稀有给得越多（数值被动按倍数放大，武器加本武器伤害，按等级表的被动多升几级）。运气（被动「锦鲤」、工位）让稀有卡更常出现，升级时还有几率多一张卡（Vampire Survivors 的第 4 个选项），算法见 `DESIGN.md` 2.4。
- **提示**：计时器下方在 boss 来之前 20 秒出现「下一个 boss 0:12」倒计时；屏幕外的 boss 在屏幕边缘用带头像的箭头指出方向；前 3 局开局 2 秒没动会在底部提示怎么移动；每局每种 boss 招式第一次出手时，底部用红字提示怎么躲。结算页写出凶手和死因（冲锋撞死、告警弹命中……），并按死法给一条建议（只带了 1、2 把武器、被几个 boss 围住、倒在 boss 招式下……）。
- **战绩图**：结算页「生成战绩图」画一张 720×1280 的竖图（`ui/share_card.gd`）：结局、存活时间、职级（`.33` 起职级就是等级：L12，北京 P12）、击杀、最强武器、凶手、一句吐槽和二维码（`assets/art/qr_share.svg`，链接带 `?from=share`，由 `tools/make_share_qr.py` 生成）。网页上盖一层显示这张图，手机长按保存或转发，浏览器支持时有「分享」，非微信里有「保存图片」。分享不给任何奖励（微信规则禁止诱导分享）。
- **版本号**：开始画面、暂停页和结算页的右下角显示 `telemetry.gd` 的 `VERSION`，用来确认手机上是不是最新版。
- **地图**：**`0.7.0` 起硅谷改成大厂园区、没有地标**（Goggle 总部、恐龙骨架、金门大桥、胡佛塔、Levy's 球场、泛美金字塔都去掉了，其他四张图的还在）：一种草地加行道树，草坪上散着户外工位、懒人沙发、乒乓球台、咖啡车、白板、午睡舱、快递柜这些小景和公司门牌，路牌是大厂梗路名（`0.8.6` 起不立路牌）；101 换成园区大道（跑班车和外卖电动车，两边是恶搞广告牌），没有 280 和 Caltrain；天上隔一阵飞过拖横幅的小飞机；5:00 的天气「湾区地震」改成「大裁员」掉纸箱。见 `DESIGN.md` 3.1；下面是更早的样子。照湾区的轮廓排布的街区 —— 起点在帕洛阿尔托 / 山景城（科技园区、Caltrain、斯坦福钟楼，楼顶挂着 Pear、Goggle、Beta、Envy、NUTFLIX、LinkedOut 这些恶搞招牌，园区草坪上还有大号落地招牌、Goggle 的恐龙骨架和 Beta 的大拇指牌，101 边上有 Out-N-In 汉堡店），往北半岛变窄，经过 SFO 跑道到旧金山（维多利亚排屋、泛美金字塔、Sailsforce 塔、叮当车和无人车，北岸是金门大桥和金门海峡），往南是圣何塞（西班牙红瓦房、Levy's 球场，往南和往东都走不完），往西是 Sand Hill Road 的金色山丘和红杉，再往西是太平洋，往东是盐田和海湾（越往南海湾越宽，到圣何塞收尾）。US-101 沿海湾一侧、I-280 沿山一侧，画成更宽的高速：双黄线、路面画着路线盾牌、隔一个街区一块绿色路牌，路上跑着无人车；Caltrain 的铁轨沿 Alma St 贯穿南北，火车隔一阵开过（车和火车会把人和怪往两侧挤开，但不扣血；火车来之前铁轨闪红）。海岸是按街区一行一行定的（`bay_area.gd` 的 `east_shore_column` / `west_shore_column`），沿海的路不会一半泡在水里。路口的街名牌用真实街名（El Camino Real、University Ave、Sand Hill Rd、旧金山的 Van Ness Ave……）。楼只有底座（沿正面墙一条 24 像素深）挡路，楼身可以绕到后面去，人在楼后时楼会变半透明；草地上的树干和海水也挡路，楼缝里的行道树不挡。一排楼之间至少留 36 像素的缝，最大的 boss 也挤得过去。玩家和怪物都过不去（404 幽灵除外，它们穿墙）；武器的投射物从楼上飞过。怪被楼挡住时按寻路图（`flow_field.gd`）绕过去，不会贴着墙卡住。右上角写着所在的区（`.44` 前上面还有一张小地图，用户嫌太乱去掉了）；三面是海，只有往南（和圣何塞往东）走不完。`.44` 起每张地图只留 5 个能打卡的地标，其余连楼拿掉了（硅谷拿掉的是 Caltrain 站、Beta / LinkedOut / Envy / Nutflix 园区、Out-N-In、泛美金字塔、Levy's 球场，见 DESIGN.md 2.10）。
- **`0.8.4` 起只有硅谷一张地图**：伦敦、西雅图、新加坡、北京的地图脚本、图、选图页和世界地图都删了（首次加载少约 2.4 MB），它们的天气在 `maps.gd` 的 `OLD_MAP_WEATHERS` 里，硅谷照旧每局从五张图的里面抽；boss `0.8.9` 起不再按地图分，分单技能、双技能两类（`BossKits.SINGLES` / `DOUBLES`），之前也在 `maps.gd`（`OLD_MAP_BOSSES`）。
- **`0.8.6` 大厂梗去重**：四个地方梗 boss 改成大厂梗（委员会 → 审批流、GDPR 合规官 → 法务审核、老板递司康 → HR 约谈、老板画咖椰吐司 → N+1 大礼包；招式和 id 不变），以前各地图的 11 种本地小怪当换皮刷出来（`Spawner.LOOKALIKES`，抽到原型时等概率换，数值一样），撞名的「内卷」「全员开会」改掉，路口的路牌去掉。见 `DESIGN.md` 2.6、3.1。

下面几条是删其他地图之前的样子。
- **三张地图和世界地图**（`.34`）：硅谷（965）→ 西雅图（975，`seattle.gd`：南联合湖的 Amazin' 园区出生，太空针塔、派克市场、海滨摩天轮、联合湖和华盛顿湖、520 / I-90 浮桥、东区的 Microhard；本地 boss 和「下雨」「节俭」）→ 北京（996）。开始画面的「地图」按钮打开世界地图（`ui/world_map.gd`，底图 `assets/art/world_map.svg` 按 Natural Earth 公开数据画的）：旗子、航线、即将开放的城市，点城市看卡片，「出发」直接开局。解锁是通关前一张开下一张（存档 `map_wins`），现在四张都先开放（`Maps.OPEN_FROM_START`）。`.34` 起各地图有名字的区域收拢到一半左右，地标都在约 30 秒步程内。
- **伦敦**（`.37`，`london.gd`）：工时 955，排在硅谷后面、难度和硅谷一样；国王十字出生，泰晤士河横穿全图、只能走桥过河，A41 / A100 和地铁，本地小怪和 boss，「伦敦大雾」「监控探头」。世界地图 `.37` 起往东画到西欧（重新生成的 `world_map.svg`，投影常量在 `WorldMap`）。每张图的人行道小物件、车（`VEHICLES` / `TRAIN`）、区的小图标（`DISTRICTS` 的 `icon`）各不相同。
- **新加坡**（`.38`，`singapore.gd`）：工时 985；纬壹科技城出生，滨海湾（两座桥）、圣淘沙岛（一座桥，地铁开到岛上为止：`RAILWAY_TO_ROW`），CTE / KPE，本地小怪和 boss，「热浪」「罚款执法官」。
- **选目的地**（`.38`，`ui/departures.gd`）：机场出发大屏，一行一座城（`Maps.ROUTE`，还没做的城市也在），选中后显示登机牌（`Hud._show_boarding_pass`，航线是 `ui/world_map.gd` 画的一小段世界地图）。`.34`–`.37` 的整页世界地图去掉了。
- **测试模式**（`.34`，`test_mode.gd`）：网址加 `?debug=1`（电脑版 `--debug`）。开始画面多一行「测试」：从 0:00 / 3:00 / 5:00 / 7:00 / 9:00 开局（时间直接跳过去，之前的 boss 跳过，按升级曲线随机升到那个时候的职级，再给那些 boss 的选卡各随机拿一张）和无敌开关；暂停页多一排按钮：天气、特邀 boss、下个 boss、升一级、无敌。测试局不存档、不上报对局数据。
- **各地图的怪**（`.36`）：西雅图、北京有自己的一套小怪（数值和硅谷的一一对应，地图数据的 `MOB_SWAPS`，`Game.spawn_enemy` 统一替换）和自己的 boss（`BOSS_SWAPS`，硅谷的 10 个排期 boss 全部按位置换掉，再加一个特邀 boss）；下面写的是硅谷的。
- **敌人节奏**：开局 30 秒只有慢吞吞的 Bug，之后加入又快又会拐的消息红点 → 未读邮件、会议邀请、404 幽灵（会穿过怪群）→ 技术债、宕机服务器。小怪不多（10 分钟时每秒刷约 6 只），压力主要来自每分钟一个的 boss，除了 1:00 的祖传技术债（只是放大的精英怪），每个都有自己的招式：2:00 主库宕机（脚下红圈填满后炸开、把人和小怪都震开），3:00 裁员通知（蓄力后沿红色通道冲锋），4:00 Deadline（头顶 25 秒倒计时，没按时打掉就暴走；按时打掉钱袋保底 A 轮），5:00 AI 大模型（在你身边变出一碰就碎的半透明分身），6:00 投资人（金圈里的小怪减伤一半，死后洒一圈星星），7:00 屎山代码（不停冒 Bug，死后裂成 3 坨），7:30 需求变更（闪现到你前进方向的红圈），8:00 P0 线上事故（向四周发告警弹，楼能挡），9:00 老板画饼（朝你要去的地方扔饼）+ AI 大模型。招式和数值以 `DESIGN.md` 为准。boss 在场时屏幕上方显示名字、血条和血量（同时有几个就显示「+N」）。前 3 分钟刷怪打折（开局是正常速率的 60%，3:00 回到满速），前 4 次升级所需经验也更少（3 / 7 / 13 / 20）。1:30 / 3:30 / 6:30 / 8:30 有包围圈事件。
- **血量**：人物脚下的血条里只写当前血量（上限看血条有多满）。
- **设置**：开始画面和暂停页的「设置」是一整页：中文 / English、音效和音乐开关；手机上还有屏幕方向（跟随手机 / 横屏）（`0.8.10` 前还有陀螺仪开关）；选择存在 `user://settings.cfg`（网页版在浏览器的 IndexedDB 里）。没选过语言的一律先显示中文。
- **横竖屏**：手机默认竖屏，布局跟着手机方向走（竖着拿是竖屏布局，横过来是横屏布局），这是同类手游（Vampire Survivors、弹壳特攻队）的默认做法，适合单手拇指操作。设置里选「横屏」的话，竖着拿时整个游戏（连加载页）转 90° 铺满屏幕，把手机横过来就是正的，竖屏锁定开着也行。电脑一律横屏，窗口比宽还高时加上下黑边。较长的屏幕会多看到一点视野。

## 结构

```
project.godot          # 逻辑分辨率 640×360（手机竖拿时以 360×640 为基准），canvas_items + 非整数缩放，SVG 按 4 倍导入
scenes/main.tscn       # 只有一个挂着 game.gd 的根节点，其余都在代码里创建
scripts/
├── game.gd            # 一局的总控：分层、空间网格、敌人/掉落 tick、经验与升级、boss 和会议室的选卡、胜负、横竖屏切换
├── player.gd          # 移动（键盘 + 触屏摇杆）、属性、受击无敌帧
├── enemy.gd           # 敌人（由 game.gd 统一 tick，便于用网格做互相推挤）；boss 照 BossKits 走 3 秒出一招地循环
├── bosses/            # boss（`.45`）：boss_kits.gd 是每个 boss 的招式、台词、二阶段和躲法提示，单技能 / 双技能名单和按出场顺序的强度（`0.8.9`）；boss_attack.gd 基类 + melee / placed / ranged 三类攻击
├── hostile_shot.gd    # boss 远程攻击打出来的子弹
├── flow_field.gd      # 绕楼寻路：以玩家为中心的网格做广度优先，被楼挡住的怪顺着步数绕过去
├── spawner.gd         # 敌人数据表（`0.8.6` 起含换皮小怪 LOOKALIKES）、小怪的遗言、按时间的刷怪配比、包围圈，这一局的 boss 和天气怎么抽
├── map_objects.gd     # 地图上的东西（`.99`）：快递、紧急会议室、工位
├── map_events.gd      # 5:00 的天气（每局从五张图的天气里抽一种：大裁员、下雨、大雾、热浪、沙尘暴）
├── jobs.gd            # 五个职业：专属武器、体质；武器类型的名字和颜色；这一局用哪个（今天的，测试模式能换）
├── daily.gd           # 今日局（`0.4.3`）：今天的 UTC 日期就是种子，算出今天的职业（`rotation`，`0.4.5` 起今日规则也用它），给各处发各自的随机数流（DESIGN.md 2.17）
├── rules.gd           # 规则卡和今日规则（`0.4.5`）：11 张卡、7 条规则的数据和效果，当天的 3 张卡和今日规则怎么来（DESIGN.md 2.18）
├── upgrades.gd        # 升级池：武器（类型、归属职业）/ 被动的名字、素材、每级文案、卡上的数字，武器进化，保底武器卡，稀有度和运气，应用升级
├── perks.gd / turret.gd   # 有自己玩法的被动（股票期权、背锅侠、降本增效、开源项目的炮台、站会、午休）
├── ultimates.gd / player_clone.gd / server_turret.gd / ultimate_timer.gd   # 各职业的技能（`.81`）：设计师的分身、运维的扩容炮台、技能生效时头顶的字和倒计时
├── weapons/           # weapon.gd 基类 + 15 种攻击方式（aimed / facing / bomber / strike / toss / aura / swing / poke / guides / trail / zone / orbit / squad / bounce / ricochet），各自带进化后的打法；专属武器的五种按两个方向的升级次数算数值
├── city.gd            # 地图：按坐标哈希生成街区、画地面 / 马路 / 高速 / 园区大道 / 铁轨 / 跑道 / 盐田 / 海，楼、树、园区小景、门牌、广告牌，海水的碰撞，放小飞机
├── traffic.gd         # 高速上的车（硅谷 `0.7.0` 起是园区大道上的班车和外卖电动车）、铁轨上的火车（硅谷没有）（位置只由时间算出，不存状态）；撞到人和怪往两侧推开，不扣血；火车来前铁轨闪红
├── maps.gd            # 地图：`0.8.4` 起只有硅谷；删掉的四张图的 boss 和天气（每局照旧从五张图的里面抽）
├── bay_area.gd        # 硅谷地图数据（`0.7.0` 起是大厂园区）：分区、树、园区小景、草坪上的楼（`0.8.11` 前是门牌、大 logo、班车涂装）、广告牌和横幅的文字、恶搞公司品牌；地标（STAMPS）`0.7.0` 起是空的，街名 `0.8.6` 起没有
├── billboard.gd       # 园区大道边的恶搞广告牌（`0.7.0`）
├── daylight.gd        # 一局的天色：下午、金色下午、傍晚、夜里（`0.6.0`）
├── banner_plane.gd    # 拖着横幅的小飞机（`0.7.0`），`0.8.11` 起只在送快递时飞、飞到落点上空把快递扔下来
├── test_mode.gd       # 测试模式（?debug=1）：从第 N 分钟开局、无敌、暂停页的测试按钮
├── freeway_sign.gd    # 高速路牌（文字用游戏字体现画；硅谷 `0.7.0` 起没有高速；楼顶招牌 brand_sign.gd、门牌 monument_sign.gd、大 logo logo_sculpture.gd `0.8.11` 删了，路口街名牌 street_sign.gd `0.8.6` 删了）
├── art.gd             # 按名字取素材、楼的裁边、配色（界面用的 Sokosoko 色板）、字体
├── lang.gd            # 中→英翻译表（代码里的中文就是原文）与语言切换
├── settings.gd        # 存设置
├── progress.gd        # 跨局存档（user://progress.cfg）：成就和累计数据（`0.4.0` 前的打卡、返聘、工资、培训，`0.4.4` 前的图鉴和战绩留着不读），两份存档的合并规则；测试机器人只记在内存里
├── leaderboard.gd     # 排行榜（今日榜、总榜）和昵称，走 Nakama
├── avatar.gd          # 工牌上的头像（`0.8.0`）：拼部件画脸
├── device.gd          # 网页版跑在什么设备上（冒烟测试能假装是手机）
├── cloud.gd           # 云存档：每台设备一个匿名 Nakama 账号、开局合并、存档后上传、存档码、删除（见下文「云存档」）
├── feedback.gd        # 提意见（.94）：发到 Nakama 的 survivors_feedback，只有管理后台能看（DESIGN.md 2.15）
├── achievements.gd    # 成就：列表、跨局进度、什么时候算拿到；也记累计击杀、打掉 boss、最长存活
├── bestiary.gd        # 怪物图鉴：分组、每种怪的吐槽（给官网用；`0.4.4` 起游戏里没有图鉴页）
├── sound.gd           # 音效和音乐：挂在场景树根上（重开一局音乐不断），常见音效限频，连续捡星星音调递增；音乐和音效分两条 bus，HUD 每帧报告界面 / 血量 / 时间，音乐据此让位或提速，低血量响心跳
├── telemetry.gd       # 匿名对局数据，发到 stats.lab115.com 的 Umami（见下文「对局数据」）
├── boss_pointers.gd   # 屏幕边缘指向屏幕外 boss 和已开门地标的箭头
├── view_25d.gd        # 2.5D 画面（`0.8.16` 起默认关，`?view=25d` 打开；`0.5.0`–`0.8.15` 默认开）：斜着看的镜头、2D 地面铺成一张图、站着的图立成卡片、屏幕上的伤害数字；看得到的地面梯形（屏幕里外、刷怪点、屏幕里的方框）；测试模式的帧耗时（DESIGN.md 4.4）
├── pickup.gd / projectile.gd / effects.gd
├── ui/hud.gd          # HUD（顶栏、boss 条和倒计时、触屏摇杆、底部提示、成就弹条）和首页（开始搬砖；不止一个职业开放时上面有职业头像）/ 成就 / 个人（`0.4.4` 起一页：名片、累计数据、云存档）/ 排行榜（`0.4.3` 起今日榜 + 总榜，之前是职业榜）/ 升级（含 boss 选卡、`0.4.5` 起开局的规则卡）/ 暂停 / 结算 / 设置画面
├── ui/staff_badge.gd  # 工牌（`0.8.0`）：挂绳、头像、昵称、入职第几天
├── ui/skill_cut_in.gd # 放技能时停一下的斜色带动画（`0.1.1`）
├── ui/ui_kit.gd       # 界面控件：按钮、卡片、分段选择、开关、标签、等级点（照设计画布）
└── ui/share_card.gd   # 结算页的战绩图
tests/smoke_test.gd    # 机器人自动玩一局的冒烟测试
tests/balance_bot.gd   # 会玩的机器人（挑卡、躲红圈、捡星星），校准平衡公式用（DESIGN.md 2.8）
tests/cloud_test.gd    # 云存档对着 Nakama 服务器的测试：两台设备用存档码合并、换码、删除、连不上
addons/com.heroiclabs.nakama/   # Nakama 的 Godot 客户端（Apache-2.0，固定在 heroiclabs/nakama-godot 的 6dc7b39，只留 api / client / socket / utils，去掉了 Satori、C# 工具和 autoload 辅助脚本）
tools/                 # 导出 Web 版、下载 Web 导出模板、渲染启动图和 PWA 图标、重新下载 soco-st 素材、裁剪字体、生成战绩图的二维码；godot_xvfb.sh 在 Docker 的虚拟屏上跑 Godot 截图（不在本机开窗口）；promo/ 按分镜出宣传视频（画幅、语言、季节、字幕、配乐都是参数，见 tools/promo/README.md）
assets/icons/          # App 图标，180 那张是网页的 apple-touch-icon（tools/render_icons.gd 从 assets/art/logo.svg 生成，改了 logo 要重跑；PWA 目前关着）
assets/art/            # 自绘 SVG（主角、敌人、武器、道具、场景、图标）
assets/fonts/          # Nunito + 思源黑体，只留游戏用到的字，思源黑体另收 GB2312 全部字给玩家的昵称（tools/subset_fonts.py 生成，glyphs.txt 是字表；OFL，许可证同目录）
assets/audio/          # sfx/ 音效（按用途命名）、music/ 标题和战斗两首循环音乐（.import 里开了 loop）
assets/soco-st/        # soco-st 的楼（入库；tools/fetch_soco_st.sh 记录来源、可重新下载）
assets/soco-st/ui/     # soco-st 插画（0.7.1）：奖牌、结算页和战绩图的插画、首页和加载页的写字楼（tools/prepare_soco_st.gd 下载、裁好、缩好）
assets/soco-st/guide/  # 官网用的 soco-st 插画（WebP，tools/build_site.py 内嵌；.gdignore 让游戏不导入）
assets/avatar-parts/   # 拼头像的部件（0.8.0，notion-avatar 的 Noto 风格线稿 SVG；.gdignore，游戏用的是 tools/build_avatar_parts.py 打成的 scripts/avatar_parts.gd）
```

**平衡公式**（`.72`）：改数值前后各跑一次 `godot --headless --path . -s tools/dump_compendium.gd -- /tmp/compendium.json && python3 tools/balance.py /tmp/compendium.json`，它按 DESIGN.md 2.8 的固定公式算各地图开局的预测撑过 10 分钟的比例（`0.4.0` 起没有局外成长，只剩这一列；之前还有培训 / 打卡 / 练满）；公式不改，只在用 `tests/balance_bot.gd` 重新校准时改它顶部的 `PARAMS`。

**渠道报表**（`.94`）：`python3 tools/channel_report.py [--days 30]`，同样走只读查询脚本，按浏览器第一次打开时的渠道（`source`）出设备数、次日 / 7 日内回访、人均局数、撑到 10:00 的比例；每个渠道的链接见 `../README.md`「渠道链接」。

**成就达成率**：每次发版前跑一次 `python3 tools/achievement_rates.py`，它经本机的只读查询脚本（`~/.claude/bin/umami-readonly-query`，走 SSH 读 Umami 的库）统计每个成就有多少玩家拿到，写进 `scripts/achievement_rates.gd`；玩家不满 30 人时游戏用 `achievements.gd` 的估计值。

**换皮 / 加城市**：攻击方式的脚本按「怎么打」命名，名字和素材都在数据表里 —— 敌人在 `spawner.gd` 的 `ENEMY_TYPES`，武器和被动在 `upgrades.gd`，地图（分区、地标、招牌、广告牌）在 `bay_area.gd`，boss 的招式和台词在 `bosses/boss_kits.gd`。新加的中文文案要同步加进 `lang.gd` 的 `EN`；文案里有字体还没收的字时，重跑 `tools/subset_fonts.py`（CI 的 `check-project.mjs` 会查出漏掉的字）。

**恶搞招牌**：故意不用任何真实 logo —— 名字和图标都是自己画的谐音梗，避免商标和版权问题。加新招牌改 `bay_area.gd` 的 `BRANDS`。

**调数值**主要改三处：`spawner.gd` 的 `ENEMY_TYPES` / `WAVES` / `EVENTS` 和刷怪速率，`weapons/*.gd` 顶部的等级表（改了记得同步 `upgrades.gd` 的卡片文案），`game.gd` 的 `xp_to_next()`。**每次上线**都把 `telemetry.gd` 的 `VERSION` 加一（纯数字，64 起不带日期；之前是「2026-10-28.63」这样），线上数据才分得清改前改后，开始画面上显示的版本号也才对得上每次部署。

## 对局数据

线上每一局都会匿名上报到自建的 Umami（stats.lab115.com，和 daily 共用一个实例），用来看难度和平衡：
- `game_ready`：每次打开页面、开始画面出来时发一次，带 `load_ms`（从开始加载页面算起的毫秒数）。有浏览量没有它的，就是加载时流失的人；`.30` 起还带 `from`、`runs_before`、`lang`，好按来源和新老玩家看谁在开始画面就走了。
- `run_start`：职业（`job`）、设备（手机 / 电脑）、屏幕尺寸、横竖屏、语言、陀螺仪（`0.8.10` 起不带）/ 音效 / 音乐开关、这台设备之前玩过几局、`from`（链接上的 `?from=`，战绩图二维码带进来的是 `share`），页面打开后的第一局还带 `page_ms`（开局时距离打开页面多久）；`.19` 起带 `stamps`、`achievements`（这台设备打过几个卡、拿了几个成就：打卡有永久加成，比强度时要按它分开看），`.20` 起带 `map`（`sv` 硅谷 / `bj` 北京），`.28` 起带 `cloud`（这台设备云存档的状态：`synced` / `offline` / `connecting` / `disabled` / `off`，用来看微信等内置浏览器里连不连得上；不带账号），`.30` 起带 `page_run`（这一局是这次打开页面的第几局，2 以上就是「再来一局」）。
- `run_end`：职业（`job`）、结局（`died` / `full` 自己结束（`0.12.1` 起撑满 20 分钟、`0.12.0` 是 30 分钟，实际都到不了；`0.11.0` 是打满 10 分钟，更早是撑满 60 分钟）/ `win`（`0.3.29`–`0.4.0`：撑过 10:00 后倒下）/ `restart` 从暂停页重开、早退 / 下班（`0.12.1` 起进结算页）或结算页回主页（`.46` 前叫换职业） / `quit` 中途关页面）、存活秒数、等级、击杀、最后伤到玩家的怪（死了就是凶手）和那一下是怎么打中的（`killer_how`：contact / charge / bullet / pie）、武器和被动等级、进化了的武器（`evolved`）、各武器伤害占比（`dmg_*`，百分比，只有打出过伤害的才有）、选卡顺序（专属武器的方向卡记成 `prd:b` 这样）、`offered`（每张卡被拿出来几次，和选卡顺序一起算选中率）、`chests`（年终奖开出的绩效：`angel` / `series_a` / `ipo` 是绩效 B / A / S，沿用钱袋时代的 id）、`.46` 起的 `chest_upgrades`（年终奖送的升级，按顺序的卡 id，写法同 `picks`）、每 30 秒一个「秒:等级/血量/敌人数」的时间线、遇到和打掉的 boss 数、结束时所在的区（`district`）、平均和最差帧率；`.19` 起带 `new_stamps`、`new_achievements`（这局新打卡的地标和新拿的成就，逗号分隔），`.20` 起带 `map`，`.21` 起带 `boss_rolls`（这局的 boss 排期：出场秒数、种类、`+` 额外招式、`!` 词条，如 `62:layoff+quake!996`），`.27` 起带 `luck`（结束时的运气）、`rarities`（这局拿到的升级按稀有度计数，普通,优秀,稀有,史诗,传说，如 `14,5,2,1,0`）和 `lucky_cards`（运气多给了一张卡的升级次数），`.96` 起带 `rerolls`（这局刷新了几次升级卡，刷出来的卡也算进 `offered`；买了几级刷新在 `run_start` 的 `training` 里，如 `reroll:2`）。每局带一个随机 id，用来去重。
- **`0.4.0` 起**（去掉局外成长）：`run_start` 不再带 `stamps`、`revives`、`training`、`salary`；`run_end` 不再带 `chests`、`chest_upgrades`、`salary`、`red_packets`、`new_stamps`、`checkins`、`forms`、`revive`、`revive_at`，加 `boss_picks`（这局 boss 和会议室给的选卡拿了几次）。上面两条里提到这些字段的是 `0.3.x` 及以前的数据。
- **`0.12.1` 起**（五种结局，`RunHistory.ENDINGS`）：`result` 加 `won` 就能分出来——`died` + 没到 10:00 是被裁、`died` + 过了 10:00 是累倒、`restart` + 没到是早退、`restart` + 过了是下班、`full` 是通宵（20:00，`seconds` 最多 1200）。`quit`（关页面）不算在内，历史战绩不记。
- **`0.12.0` 起**（10:00 后加班）：局不在 10:00 结束，`seconds` 又会超过 600（`0.12.0` 最多 1800，`0.12.1` 起 1200）；在加班里倒下的局 `result` 是 `died`、`won` 是 true；`bosses` 只列 10 分钟里的 boss。
- **`0.11.0`**（一局最多 10 分钟，比分数）：`run_end` 多 `score`（这局的分数）；`won` 还是撑到了 10:00，这时 `result` 一定是 `full`。
- **`0.4.1`–`0.10.11`**（去掉 10 分钟的通关）：`run_end` 的 `result` 不再有 `win`，倒下都是 `died`；`won` 字段还在，意思不变：这局撑过了 10:00（要数撑过 10 分钟的局就看它）。
- **`0.5.12` 起**：`run_end` 加 `fps_timeline`，每 30 秒一段的「平均 / 最低」帧率，用 `;` 隔开（`58/41;57/39`），第 n 段是 30·(n−1) 到 30·n 秒，最后一段是这局结束时那段、跑到哪算到哪，`-` 是那段一秒都没采到（开局 5 秒不采）；和 `fps_avg`、`fps_worst` 一起看卡在哪个时候。
- `load_abandoned`（`.30`，网页发）：游戏还没加载出来（没到 `game_ready`）页面就被切走或关掉，带 `ms`（等了多久）和 `progress`（下载到百分之几，不知道时是 -1）。手机只是临时切到别的 App 也会发，同一个 `page` 后面有 `game_ready` 的就是回来了。连统计脚本都还没加载好时存进 localStorage，下次打开再补发。
- `cloud_action`（`.30`）：云存档和「个人 → 云存档」页（`.96` 前在「设置」里），`action` 加 `result`：`connect`（每次打开页面第一次同步完时一条：`synced` / `offline`，带 `ms`、`merged` 云端有没有带来进度）、`open`（打开「存档」页，带 `status`）、`code`（生成存档码：`ok` / `offline`）、`copy`（点了「复制」）、`copied`（网页浮层里的复制按钮：`ok` / `hold`，`hold` 是只能长按复制）、`redeem`（输入存档码：`ok` / `invalid` / `not_found` / `offline`，`previous` 是换之前的账号）、`redeem_cancelled`（输入框点了取消）、`delete`（`ok` / `offline`，`account` 是被删的那个）、`enable`。
- `share`（`.30`）：战绩图。`open` 由游戏发，带 `where`（`end` 结算页 / `pause` 暂停页）；之后网页浮层发 `share`（点了分享）、`shared` / `share_cancelled`（系统分享面板的结果）、`save`、`close`。微信里长按图片保存看不到。
- `js_error`：网页和引擎的脚本错误（引擎的错误经 `console.error` 打出来），每次打开页面最多 5 条。

不记录任何身份信息和位置。`.30` 起网页给每条事件加上 `install`（这个浏览器的随机安装 id，存在 localStorage 的 `survivors-install`，清网站数据就换一个）、`page`（每次打开页面一个，存下来的中途退出的局保留它原来那次的），以及云存档登录后的 `account`（Nakama 的账号 id，用存档码换设备的人几台设备是同一个；它不是登录凭证，能登录的设备 id 和存档码不会发出去），用来数玩家、看回访、把同一次打开和同一个账号的事件串起来。中途关页面的局：游戏每 10 秒把进度存进 localStorage，关页面或页面被切到后台时由网页发出去（Umami 用 keepalive 发送；手机常常先把页面切到后台、之后直接杀掉，不触发关页面事件）；App 内置浏览器常常来不及发，所以关页面时发完不删存档，下次打开时再补发一次才删 —— 同一局可能收到两条 `run_end`，查数据时按 `run` 去重、取 `seconds` 最大的那条。上报只在 survivors.lab115.com 上发生（Umami 脚本的 `data-domains`），编辑器、本地导出和冒烟测试都不会发。网页这边的代码在 `export_presets.cfg` 的 `html/head_include` 里。

## 云存档

规则和界面见 `DESIGN.md` 2.11，服务端部署见 `../README.md`。代码在 `scripts/cloud.gd`：

- 挂在场景树根上（和 `Sound` 一样，重开一局时不重建），只在 survivors.lab115.com 上连 `https://nakama.lab115.com`；本地导出（`localhost`）连 `http://127.0.0.1:7350`；电脑版加 `--cloud=local` 或 `--cloud=<url>` 才连；冒烟测试不连。
- 服务器上每个玩家一个存储对象（`progress` / `main`，只有本人能读写），内容是 `Progress.to_text()`（ConfigFile 自己的文本格式，整数和数组不会像 JSON 那样变形）。写入时带上读到的版本号，被别的设备抢先写了就重读再合并。
- 存档码是账号上绑的 Nakama custom id，设备 id 是 device id。Nakama 的日志关掉了：网页会把引擎打出来的错误当成 `js_error` 上报，手机没网不算错误。
- `Cloud.SERVER_KEY` 要和 `docker-compose.yml` 里的 `--socket.server_key` 一致（它会打进游戏包，本来就不是秘密）。

本地测试要先起一个 Nakama（和线上同一份 `docker-compose.yml`，另加一个把 7350 端口映射出来、数据库放别处的 override 文件，再给一组随便的密钥）：

```bash
cd ../../..   # 仓库根目录
docker compose -p survivors-cloud -f docker-compose.yml -f /path/to/override.yml --env-file /path/to/test.env up -d nakama nakama-db
```

override 文件里给 `nakama` 加 `ports: ["127.0.0.1:7350:7350"]`；`test.env` 里写 `NAKAMA_SECRET=…` 和 `NAKAMA_CONSOLE_PASSWORD=…` 两行（本地随便填，只用字母和数字）。然后：

```bash
godot --headless --path . -s tests/cloud_test.gd          # 两台设备合并、换码、删除、连不上，全部通过时退出码 0
godot --always-on-top --fixed-fps 60 --path . -s tests/smoke_test.gd -- --window=405x720 --handheld --seconds=2 --save-page --cloud=local --shots=/tmp/shots   # 截「设置」和「云存档」页（连上、带存档码）
```

两个测试的进度和设备 id 都只在内存里，不会碰你本机的存档。网页版的复制和输入浮层要导出后在浏览器里试（`./tools/export_web.sh`，在 `localhost` 打开就会连本机的 Nakama）。

## 素材

- 角色、敌人、武器、道具、场景和图标都是手写的 SVG（`assets/art/`），粗描边平涂风格。新增素材照着现有的写：64×64 viewBox、描边色 `#2f3542`（和界面文字同一个墨色）、线宽 3.5。
- 界面照设计画布「硅谷幸存者 · 界面设计」（Sokosoko 设计规范，仿 soco-st.com 的风格）：米白底、白卡片、墨色文字和描边、能点的都是胶囊形；主按钮是暖黄（`#f7c948`）加墨色硬阴影，每屏一个；暂停游戏的对话框用深色遮罩，结算和设置是整页。竖屏按 360 宽和设计稿一比一，横屏排成两栏。色值在 `art.gd`，控件在 `ui/ui_kit.gd`，规则见 `DESIGN.md` 第 4 节。
- 楼和界面插画（`0.7.1`：奖牌、结算页插画、写字楼、官网配图，见 `DESIGN.md` 4.1）来自 [ソコスト（soco-st.com）](https://soco-st.com/guide)：可商用、可用于游戏、不需署名，但**禁止把图片本身当免费 / 图库素材再分发**，也禁止以它为底稿另画、拿去喂 AI。PNG 放在 `assets/soco-st/` 里入了库，好让部署时直接构建；仓库是公开的，原图因此能被直接下载，这是有意接受的风险。
- 字体：标题和数字用 [Nunito](https://github.com/googlefonts/nunito)（圆体，只有拉丁字母），其余和所有中文用 [思源黑体 / Noto Sans SC](https://github.com/notofonts/noto-cjk)，都是 SIL OFL 1.1。两个都是可变字体，一个文件出所有字重；完整的思源黑体有 17 MB，`tools/subset_fonts.py` 只留脚本字符串里用到的字（约 1300 个），思源黑体另外收 GB2312 的全部字符和带重音的拉丁字母，好显示玩家自己起的昵称（`0.8.3`，一共约 7600 个字；网页版不能借用系统字体）。思源黑体 `0.8.4` 起存成 WOFF2（Brotli 压缩，Godot 直接读，字和字重不变），约 1.9 MB（TrueType 是 3.7 MB）；Nunito 42 KB。要装 brotli 才写得出 WOFF2：
  ```bash
  python3 -m venv /tmp/fonttools && /tmp/fonttools/bin/pip install fonttools brotli
  /tmp/fonttools/bin/python tools/subset_fonts.py
  ```
- 头像部件（`0.8.0`，工牌和入职，见 `DESIGN.md` 2.19）来自开源的 [notion-avatar](https://github.com/Mayandev/notion-avatar)（Noto 风格线稿，原作 Felix Wong）：项目说明写 CC0，原作者的售卖页没写授权、写明不能做 NFT，见 `assets/avatar-parts/CREDITS.md`。改了部件要跑 `python3 tools/build_avatar_parts.py` 重新生成 `scripts/avatar_parts.gd`。
- 音效：Kenney 的 Interface / Sci-Fi / Digital / RPG 几个音效包（CC0，取自 OpenGameArt），加一个自己合成的心跳，按用途改了名，来源和原文件名对照见 `assets/audio/README.md`。音乐：[Ninja Adventure](https://github.com/pixel-boy/NinjaAdventure) 的 theme_lost_village（标题）和 theme_plain（战斗），CC0。都不需要署名，游戏里也不写出处。

## 测试

机器人会躲最近的怪、顺路捡掉落、随机选升级，跑完打印统计（含 1 / 3 / 5 / 7.5 / 10 分钟时的等级、各武器伤害占比、最慢一帧）；出现脚本错误时看输出里的 `SCRIPT ERROR`，基本不变量不满足时退出码为 1。

```bash
cd apps/survivors/game
godot --headless --path . --import                                                       # 首次或新增脚本后，生成类缓存
godot --headless --fixed-fps 60 --path . -s tests/smoke_test.gd -- --seconds=610          # 普通一局
godot --headless --fixed-fps 60 --path . -s tests/smoke_test.gd -- --seconds=610 --god    # 无敌跑满 10 分钟，压测性能（--seconds=760 再看两分钟加班）
godot --headless --fixed-fps 60 --path . -s tests/smoke_test.gd -- --seconds=180 --view=25d   # 用 2.5D 画面玩一局（0.8.16 起默认是平面画面）。帧耗时只在测试模式打：游戏本身加 --debug --meter，网页 ?debug=1&meter=1
godot --headless --fixed-fps 60 --path . -s tests/smoke_test.gd -- --seconds=90 --restart-at=40   # 验证重开
godot --headless --fixed-fps 60 --path . -s tests/smoke_test.gd -- --seconds=180 --god --all-weapons=5   # 职业能拿的武器全满级，看各自的伤害占比
godot --headless --fixed-fps 60 --path . -s tests/smoke_test.gd -- --seconds=610 --job=pm   # 用某个职业玩一局
godot --headless --fixed-fps 60 --path . -s tests/smoke_test.gd -- --seconds=300 --card=okr --rule=inspection   # 指定规则卡和今日规则（0.4.5）
godot --headless --fixed-fps 60 --path . -s tests/smoke_test.gd -- --seconds=90 --day=20791   # 玩某一天（1970-01-01 起的天数）的今日局：那天的职业和种子
godot --headless --fixed-fps 60 --path . -s tests/smoke_test.gd -- --seconds=90 --seed=random   # 不用今天的种子，自己随机一个（--seed=文字 则用这段文字当种子）
godot --headless --fixed-fps 60 --path . -s tests/smoke_test.gd -- --seconds=90 --job=ops --only-perks   # 升级只拿被动，只看开局武器本身的强度
godot --headless --fixed-fps 60 --path . -s tests/smoke_test.gd -- --seconds=30 --god --job=ops --evolve   # 职业能拿的武器全部满级并进化
godot --headless --fixed-fps 60 --path . -s tests/smoke_test.gd -- --seconds=60 --god --perks=standup:5,cost_cut:5 --boss=incident,pie_boss   # 开局带上这些被动、把这些 boss 叫到身边
```

截图要去掉 `--headless`（会在屏幕上弹窗口；macOS 上窗口被挡住或屏幕休眠时 Godot 会停止渲染，之后的截图都停在那一帧，所以加 `--always-on-top`，并尽量让一次截图的局短一点）：

```bash
godot --always-on-top --fixed-fps 60 --path . -s tests/smoke_test.gd -- --lang=zh --seconds=80 --god --die-at=75 --pause-at=40 --shots=/tmp/shots --shot-every=30
```

`--map=` 和截选图页的 `--map-picker` `0.8.4` 随别的地图删了（选目的地页的 `--departures` 更早就没了）。开局马上来一场天气（今天抽到的那种）：`--weather`。看首页进去的各页（`.96`）：`--collection=0`（成就；`1` 在 `0.4.0` 前是打卡，现在也是成就）、`2`（个人；`3` 战绩、`4` 图鉴 `0.4.4` 去掉了）；出发页和它的 `--depart` `0.4.1` 去掉了。`--stamps`、`--revives`、`--salary`、`--meta=full` `0.4.0` 起没了。看排行榜页：`--board`（今日榜）、`--board=total`（总榜），配 `--cloud=local` 才有数据。`0.9.0`（大厂榜）：`--board=company` 看「大厂」页，`--collection=6` 看入职页上的公司列表，`--company=bytehop` 当作已经选了那家公司（工牌抬头、战绩图会带上）。不加 `--seed` 时机器人玩的就是今天的今日局，同一天跑几次天气、boss、地图上的东西都一样；`tests/balance_bot.gd` 默认 `--seed=random`。机器人的成就只记在内存里，不会写进你本机的存档。

```bash
godot --always-on-top --fixed-fps 60 --path . -s tests/smoke_test.gd -- --window=405x720 --handheld --seconds=3 --collection=0 --shots=/tmp/shots
```

截图时加 `--share` 还会把结算页的战绩图存成 `shot_share.png`（同时有 `--pause-at` 时存暂停页「分享」的进行中战绩图 `shot_share_pause.png`）（`0.4.0` 前开年终奖时还截 `shot_chest.png`）；加 `--luck=300` 更容易看到稀有卡。

测试默认静音（加 `--sound` 才放音效和音乐：没人听，而且退出时还在放的音频会被报成资源泄漏）。截图时会额外截开始画面、第一次升级、暂停和结算界面；加 `--window=405x720 --handheld` 看手机竖着拿时的样子（再加 `--orientation=landscape` 看选了横屏时转 90° 的样子），`--lang=en` 截英文，`--hold-hp=0.2` 让血量停在 20%（看低血量时血条的颜色和闪烁），`--shot-every` 小于 1 秒时文件名带小数秒，`--teleport=X,Y` 开局把角色传到某处看某个区（比如 `--teleport=-280,-1600` 是旧金山的排屋，`--teleport=1700,400` 是海边）。

## 发布

push 到 main 就行：Coolify 构建 `apps/survivors/Dockerfile` 时会下载 Godot、从这个目录导出 Web 版（`tools/export_web.sh`），不需要在本地导出、也不提交导出产物。

导出脚本会把游戏包改名成带内容哈希的 `index-<哈希>.pck`，并改写 `index.html` 里的 `GODOT_CONFIG.mainPack` 指向它：页面只会加载和自己同一次导出的包，nginx 也可以让浏览器永久缓存这个包（`index.html` 本身每次都校验）。`0.8.5` 起引擎也一样：`index.wasm`、`index.js` 和两个音频 worklet 改名成 `engine-<哈希>.*`（引擎按 `GODOT_CONFIG.executable` 找这几个文件，页面的 `<script>` 跟着改），只有升级 Godot 时才变，nginx 给它们一年的 `immutable` 缓存，Cloudflare 也可以按缓存规则长期缓存。脚本还把 `VERSION` 写进 `version.txt`：一个开着的标签页从后台切回来时，如果线上已经是新版本、而且没有正在进行的一局，网页会自动刷新到新版本（代码在 `export_presets.cfg` 的对局数据脚本里）。

**游戏包要每次导出都一样**（`0.8.6`）：内容没变，哈希就不该变，否则只改官网或文档也会让玩家重新下载整个包。部署在 Docker 里从头构建、没有 `.godot` 缓存，场景从 `.tscn` 转成二进制时，没写 `unique_id` 的节点每次拿到一个随机编号，所以入口场景 `scenes/main.tscn` 的根节点写死了 `unique_id=1`（之前线上两个只差官网文字的包，唯一的不同就是这个编号）。新加场景或节点时也写上固定的 `unique_id`。本机导出有缓存，看不出这个问题；要验证就复制一份不带 `.godot` 的项目，从头导出两次比哈希。

想在本地先看 Web 版：装好 Web 导出模板后跑 `./tools/export_web.sh`，产物在 `apps/survivors/public/`（不入库），用任意静态服务器打开。模板用 `python3 tools/fetch_web_templates.py 4.7.2 "$HOME/Library/Application Support/Godot/export_templates/4.7.2.stable"` 装（只下 Web 那 20 MB，不下完整的 1.3 GB）。

**PWA 目前关着**（`export_presets.cfg` 的 `progressive_web_app/enabled=false`，图标和其余配置都还在）。之前开过一阵，那时访问过的浏览器里还留着缓存优先的 service worker，所以导出脚本会把 `tools/service_worker_removal.js` 放在原来的 `index.service.worker.js` 位置：老浏览器检查更新时会换上它，它清空缓存并注销自己；网页外壳里也有一段兜底脚本做同样的事。这些老访客发版后第一次打开还是旧版，再打开就恢复正常。以后要重新开 PWA，把开关打开，并把导出脚本里复制这个文件的那行去掉。

## 已知限制

- 首次加载约 16 MB（gzip 后：引擎 wasm 10 MB + 游戏包 6.2 MB，其中音乐约 1.8 MB）；之后游戏包没变就直接用浏览器缓存，wasm 按 ETag 复用。
- 数值是用机器人粗调的（机器人只会躲怪，不会利用地形），手感以真人为准；线上的对局数据（见「对局数据」）是之后调数值的主要依据。
