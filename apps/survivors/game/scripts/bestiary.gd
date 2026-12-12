class_name Bestiary
extends RefCounted
## 怪物图鉴: every enemy a run can meet, grouped, each with a line about it, as the 官网 lists them
## (tools/dump_compendium.gd). The game's own 图鉴 page went in 0.4.4 (the user: 个人那里优化下，能删就
## 删) with what it kept across runs, the enemies met and killed of each kind; saves still hold
## them ("seen", "kills_by_type"), unread.

## The crowd, the same everywhere (.41; .36-.40 each map had its own), then the bosses by kind
## (0.8.9: BossKits.SINGLES and DOUBLES; .45–0.8.8 each map's four, .99–0.8.8 shown by the slot
## they came at; until .44 eleven a map).
const GROUPS := [
	# Each with its look-alikes after it (Spawner.LOOKALIKES, 0.8.6).
	{"name": "小怪", "ids": ["ping", "dingding", "at_here", "small_req", "bug", "sev3_ticket", "mail", "daily_report",
		"code_review", "meeting", "group_chat", "one_on_one", "kpi", "ghost", "read_no_reply", "night_page", "techdebt",
		"six_pager", "traffic_flood", "server", "cloud_bill"]},
	{"name": "单技能 boss", "ids": BossKits.SINGLES},
	{"name": "双技能 boss", "ids": BossKits.DOUBLES},
]
## A line about each.
const NOTES := {
	"ping": "永远清不完的未读",
	"bug": "修好一个，冒出两个",
	"mail": "标题全是「紧急」",
	"meeting": "一小时的会，五分钟的内容",
	"ghost": "页面找不到，它却能穿墙找到你",
	"techdebt": "欠下的总要还，皮厚推不动",
	"server": "一倒就是一片，又慢又厚",
	"commuter": "西二旗站外排到马路上，只在北京的早高峰出现",
	"parcel": "当日达，一来就是一圈，只在西雅图出现",
	"dingding": "已读未读，对面都看得见",
	"small_req": "「就改一个小需求」，改了一整周",
	"daily_report": "一天三次进度汇报，汇报的就是这三次汇报",
	"group_chat": "一言不合就拉群，群比人多",
	"read_no_reply": "消息发出去，石沉大海，墙也挡不住它",
	"kpi": "数字压在身上，推都推不动",
	"traffic_flood": "大促零点，一波接一波",
	"at_here": "一条消息，全频道一起响",
	"sev3_ticket": "不急，但永远关不掉",
	"code_review": "「帮忙看一下」，一看就是两千行",
	"one_on_one": "「最近怎么样？」",
	"night_page": "凌晨三点手机一震，墙挡不住它",
	"six_pager": "开会前先默读二十分钟",
	"cloud_bill": "月底一看，比工资还高",
	"pigeon": "广场上的老住户，抢你的三明治",
	"teabag": "泡了一杯又一杯，永远喝不完",
	"visa_form": "材料交了三遍，还差一张",
	"pub_invite": "「下班喝一杯？」不去就是不合群",
	"tower_ghost": "在塔里关了几百年，墙挡不住它",
	"compliance": "每一步都要签字，推都推不动",
	"double_decker": "两层楼高的红色大块头",
	"queue_brit": "排队是信仰，一来就是一圈，只在伦敦出现",
	"mosquito": "雨季一到，满城都是",
	"gecko": "墙上趴着的老住户，一碰就跑",
	"grub_order": "「骑手已取餐」，然后迷路了",
	"align_call": "晚上十点，和总部对齐一下",
	"hungry_ghost": "七月鬼门开，墙挡不住它",
	"coe": "一张拥车证比车还贵，推都推不动",
	"durian": "地铁里禁止携带，又重又臭",
	"tissue_chope": "一包纸巾就能占座，一来就是一圈，只在新加坡出现",
	# The bosses (.45).
	"deadline": "说冲就冲，挡在路上的都被撞开",
	"server_elite": "一台挂了带着一串挂，告警跟着刷屏",
	"ai": "一个字一个字往外蹦",
	"pie_boss": "饼越画越大，期权撒一地",
	"committee": "一个章盖下来，要等五个人签字",
	"redundancy": "约你 15 分钟，出来就没工作了",
	"gdpr": "什么都要过一下法务",
	"scone_boss": "说是聊聊发展，其实是谈话",
	"monolith": "十年没拆的单体，一重启全站抖",
	"pip": "直接在你身上画个叉",
	"forms": "什么都要先填表",
	"parachute_boss": "从总部空降，落地就在你头上，还带着自己的团队",
	"kaya_boss": "每个季度调一次，没人知道自己归谁管",
	"juanwang": "原地打转，越卷越多，卷完冲上来",
	"ppt": "一页接一页，页页拍在你前面，重点全部标红",
	"annual_party": "一讲就是一小时，最后总还有一件事",
}


## The groups as the 图鉴 shows them: the crowd, the singles, the doubles (0.8.9; .99–0.8.8 every
## boss by the slot it came at, 2:00 / 4:00 / 6:00 / 8:00).
static func shown_groups() -> Array:
	return GROUPS


## The enemies of shown_groups(), what the 图鉴 counts.
static func ids() -> PackedStringArray:
	var all := PackedStringArray()
	for group: Dictionary in shown_groups():
		all.append_array(group["ids"])
	return all


## The maps an enemy turns up on: since .99 every map on offer, bosses too (drawn at their slot
## from every map's); until then a boss only on its own map's (BOSSES).
static func maps_of(_id: String) -> PackedStringArray:
	var names := PackedStringArray()
	for map_id: String in Maps.ORDER:
		names.append(TranslationServer.translate(Maps.script_of(map_id).NAME))
	return names
