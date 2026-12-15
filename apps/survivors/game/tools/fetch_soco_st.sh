#!/usr/bin/env bash
# Re-downloads the soco-st (ソコスト) building illustrations the city map uses into
# assets/soco-st/. They are committed, so a checkout doesn't need this; it records where each
# file came from and refreshes them. Terms: https://soco-st.com/guide — free for use in games,
# but not to be redistributed as material in their own right.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p assets/soco-st
base="https://soco-st.com/wp-content/uploads"
# name=file — the names are what scripts/bay_area.gd lists in LAWN_BUILDINGS. (shop_1, shop_2,
# convenience_store and supermarket went with the maps that used them in 0.8.4 and came back on
# the lawns in 0.8.11.)
for entry in \
	office=building_28209_color.png \
	midrise_bands=building_28219_color.png \
	midrise_grid=building_28228_color.png \
	commercial=building_28242_color.png \
	small_1=building_28274_color.png \
	small_2=building_28282_color.png \
	small_3=building_28288_color.png \
	small_4=building_28299_color.png \
	shop_1=building_28310_color.png \
	shop_2=building_28317_color.png \
	office_block=officebuilding_28335_color.png \
	convenience_store=conveniencestore_20339_color.png \
	supermarket=super_20316_color.png \
	hospital=hospital_20166_color.png \
	clinic=clinic_20183_color.png \
	dentist=dentalclinic_20231_color.png \
	drugstore=drugstore-_20067_color.png \
	post_office=postoffice_28472_color.png \
	police_box=policebox_28465_color.png \
	school=school_20271_color.png \
	preschool=preschool_20152_color.png \
	gym=gym_28520_color.png \
	hotel=building_28325_color.png \
	apartment=largeapartment_28380_color.png \
	department_store=department_20300_color.png
do
	name="${entry%%=*}"
	target="assets/soco-st/$name.png"
	[ -f "$target" ] && continue
	curl -fsSL -o "$target" "$base/${entry#*=}"
	echo "fetched $target"
done
