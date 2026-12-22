"""機隊圖鑑的真機照片：全部來自 Wikimedia Commons，只收允許商用的授權（CC0、CC BY、CC BY-SA，不收 NC / ND）。

檔案在 assets/fleet/photo/<slug>.jpg，統一裁成 1600x800。換照片時這裡的作者、出處、授權要一起換。
"""
LICENSES = {
    'by4': ('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'),
    'bysa3': ('CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/'),
    'cc0': ('CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'),
}


def _p(author, license, page, zh, en):
    return dict(author=author, license=license, source='https://commons.wikimedia.org/wiki/File:' + page, zh=zh, en=en, size=(1600, 800))


KIRK = 'DUNCAN KIRK'
PHOTOS = {
    'a320neo': _p('S5A-0043', 'by4', '(TWN-Taoyuan_City)_Tigerair_Taiwan_Airbus_A320-271N_B-50022_@_RCTP_2026-11-29.jpg',
                  '台灣虎航 B-50022 從札幌飛回桃園，2026 年 11 月', 'Tigerair Taiwan B-50022 back at Taoyuan from Sapporo, November 2026'),
    'a321neo': _p('4300streetcar', 'by4', 'Starlux_Airlines_Airbus_A321neo_B-58203_taking_off_from_Taoyuan_February_2026.jpg',
                  '星宇航空 B-58203 從桃園起飛，前往吉隆坡，2026 年 2 月', 'STARLUX B-58203 leaving Taoyuan for Kuala Lumpur, February 2026'),
    '737-800': _p(KIRK, 'by4', 'B-18661_B737-800,_China_Airlines,_Taipei_Taoyuan_11-09-25_(55046948064).jpg',
                  '中華航空 B-18661 在桃園機場抬頭起飛，2025 年 11 月', 'China Airlines B-18661 lifting off from Taoyuan, November 2025'),
    'a330-300': _p('4300streetcar', 'by4', 'EVA_Air_Airbus_A330-300_B-16337_at_Taoyuan_February_2026_1.jpg',
                   '長榮航空 B-16337 在桃園機場滑行，準備飛往上海，2026 年 2 月', 'EVA Air B-16337 taxiing at Taoyuan before a flight to Shanghai, February 2026'),
    'a330-900': _p(KIRK, 'by4', 'B-58304_A330-900,_Starlux,_Taipei_Taoyuan_11-08-25_(55045772782).jpg',
                   '星宇航空 B-58304 在桃園機場，2025 年 11 月', 'STARLUX B-58304 at Taoyuan, November 2025'),
    'a350-900': _p(KIRK, 'by4', 'B-18901_A350-900,_China_Airlines,_Taipei_Taoyuan_11-08-25_(55047027898).jpg',
                   '中華航空 B-18901 在桃園機場，2025 年 11 月', 'China Airlines B-18901 at Taoyuan, November 2025'),
    'a350-1000': _p('4300streetcar', 'by4', 'Starlux_Airbus_A350-1000_B-58551_departing_Taoyuan_February_2026_3.jpg',
                    '星宇航空 B-58551 離開桃園，飛往東京，2026 年 2 月', 'STARLUX B-58551 departing Taoyuan for Tokyo, February 2026'),
    '787-9': _p('4300streetcar', 'by4', 'EVA_Air_Boeing_787-9_B-17885_taking_off_from_Taoyuan_February_2026.jpg',
                '長榮航空 B-17885 從桃園起飛，2026 年 2 月', 'EVA Air B-17885 taking off from Taoyuan, February 2026'),
    '777-300er': _p('S5A-0043', 'by4', '(TWN-Taoyuan_City)_EVA_Air_Boeing_777-35EER_B-16715_@_RCTP_2026-11-29.jpg',
                    '長榮航空 B-16715 的星空聯盟塗裝，桃園機場，2026 年 11 月', 'EVA Air B-16715 in Star Alliance colors at Taoyuan, November 2026'),
    '747-8': _p('Gerard van der Schaaf', 'by4', 'D-ABYH_landing_at_FRA,_18_Aug_2025.jpg',
                '德國漢莎航空 D-ABYH 降落法蘭克福，2025 年 8 月', 'Lufthansa D-ABYH landing at Frankfurt, August 2025'),
    'a380': _p('Malokkii', 'cc0', 'Emirates_Airbus_A380-800_A6-EUD.jpg',
               '阿聯酋航空 A6-EUD 降落蘇黎世，2019 年 9 月', 'Emirates A6-EUD landing at Zurich, September 2019'),
    'atr72': _p('4300streetcar', 'by4', 'UNI_Air_ATR_72-600_B-17006_lining_up_at_Taipei_Songshan_February_2026.jpg',
                '立榮航空 B-17006 在松山機場對正跑道，準備飛往馬祖，2026 年 2 月', 'UNI Air B-17006 lining up at Taipei Songshan for a flight to Matsu, February 2026'),
    'g650': _p('Coldstreamer20', 'by4', 'N656FX_-_KHPN_-_28-12-23.jpg',
               'Flexjet 的 N656FX 在紐約州威徹斯特郡機場著陸，2023 年 12 月', 'Flexjet N656FX touching down at Westchester County Airport, New York, December 2023'),
    'concorde': _p('Ken Fielding', 'bysa3', 'G-BOAC_2_BAC-SNIAS_Concorde_102_British_Aws(last_flt)_MAN_31OCT03_(10731832873).jpg',
                   '英國航空 G-BOAC 最後一次飛行，曼徹斯特機場，2003 年 10 月 31 日', 'British Airways G-BOAC on its final flight, Manchester Airport, October 31, 2003'),
}
