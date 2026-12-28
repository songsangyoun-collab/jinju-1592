# MPFB(MakeHuman)로 사람 몸을 만드는 공통 함수. 블렌더 4.5 안에서 실행됩니다.
import importlib, os, sys
import bpy


def mp(module, key):
    for name in list(sys.modules):
        if name.endswith(module):
            return getattr(importlib.import_module(name), key)
    raise ValueError(module)


HumanService = mp('mpfb.services.humanservice', 'HumanService')
TargetService = mp('mpfb.services.targetservice', 'TargetService')
AssetService = mp('mpfb.services.assetservice', 'AssetService')
TARGETS = os.path.join(os.path.dirname(sys.modules[HumanService.__module__].__file__), '..', 'data', 'targets')

# gender 1=남, age 0.1875=어린이 0.5=25세 1=90세
PEOPLE = {
    'kim':     dict(skin='middleage_asian_male', gender=1, age=.62, muscle=.72, weight=.56, height=.56, brow='eyebrow001', t={'head/head-square': .45, 'chin/chin-width-incr': .3, 'nose/nose-hump-incr': .2}),
    'lord':    dict(skin='middleage_asian_male', gender=1, age=.68, muscle=.6, weight=.72, height=.5, brow='eyebrow003', t={'head/head-fat-incr': .45, 'nose/nose-width1-incr': .4, 'chin/chin-prominent-incr': .4}),
    'man':     dict(skin='young_asian_male', gender=1, age=.5, muscle=.55, weight=.45, height=.5, brow='eyebrow010', t={'head/head-oval': .4}),
    'soldier': dict(skin='young_asian_male', gender=1, age=.55, muscle=.66, weight=.5, height=.53, brow='eyebrow001', t={'head/head-rectangular': .5, 'nose/nose-volume-incr': .25}),
    'old':     dict(skin='old_asian_male', gender=1, age=.9, muscle=.35, weight=.4, height=.46, brow='eyebrow006', t={'head/head-invertedtriangular': .4}),
    'nongae':  dict(skin='young_asian_female', gender=0, age=.46, muscle=.45, weight=.44, height=.5, brow='eyebrow009', t={'head/head-oval': .7, 'chin/chin-width-decr': .3, 'nose/nose-width1-decr': .35, 'eyes/l-eye-scale-incr': .45, 'eyes/r-eye-scale-incr': .45, 'eyes/l-eye-corner2-up': .3, 'eyes/r-eye-corner2-up': .3, 'chin/chin-jaw-drop-decr': .3, 'mouth/mouth-angles-up': .45, 'mouth/mouth-scale-horiz-decr': .35, 'mouth/mouth-upperlip-volume-decr': .35, 'mouth/mouth-lowerlip-volume-decr': .4, 'mouth/mouth-lowerlip-height-decr': .3, 'eyebrows/eyebrows-angle-up': .5, 'cheek/l-cheek-volume-incr': .2, 'cheek/r-cheek-volume-incr': .2}),
    'woman':   dict(skin='middleage_asian_female', gender=0, age=.6, muscle=.48, weight=.55, height=.47, brow='eyebrow008', t={'head/head-round': .4}),
    'child':   dict(skin='young_asian_male', gender=.7, age=.24, muscle=.5, weight=.52, height=.5, brow='eyebrow010', t={'head/head-round': .5}),
}

BEARD = {'kim': .07, 'lord': .045, 'old': .13, 'man': .03}  # 턱수염 길이(m)


def clear():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()


def human(name):
    o = PEOPLE[name]
    info = dict(gender=o['gender'], age=o['age'], muscle=o['muscle'], weight=o['weight'], proportions=.6, height=o['height'], cupsize=.4, firmness=.6,
                race=dict(asian=1.0, caucasian=0.0, african=0.0))
    body = HumanService.create_human(mask_helpers=False, macro_detail_dict=info)
    body.name = name
    for t, v in o['t'].items():
        path = os.path.join(TARGETS, t + '.target.gz')
        if os.path.exists(path): TargetService.load_target(body, path, weight=v)
        else: print('NO TARGET', t)
    TargetService.bake_targets(body)
    HumanService.set_character_skin(AssetService.find_asset_absolute_path(o['skin'] + '.mhmat', asset_subdir='skins'), body, skin_type='GAMEENGINE')
    rig = HumanService.add_builtin_rig(body, 'game_engine')
    extra = {}
    for sub, f, typ in [('eyes', 'low-poly.mhclo', 'Eyes'), ('eyebrows', o['brow'] + '.mhclo', 'Eyebrows'), ('eyelashes', 'eyelashes02.mhclo', 'Eyelashes')]:
        extra[typ] = HumanService.add_mhclo_asset(AssetService.find_asset_absolute_path(f, asset_subdir=sub), body, asset_type=typ, subdiv_levels=0, material_type='GAMEENGINE')
    return body, rig, extra
