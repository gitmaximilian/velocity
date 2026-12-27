import type { Key } from './index';

export const en: Record<Key, string> = {
  play: 'Play', loadout: 'Loadout', profile: 'Profile', settings: 'Settings', editor: 'Map editor', together: 'With friends', training: 'Training',
  back: 'Back', close: 'Close', start: 'Start match', loading: 'Loading {name}', click_to_play: 'Click to keep playing', update: 'New version ready', reload: 'Reload',
  offline: 'Offline', guest: 'Guest',

  m_ffa: 'Free for all', m_tdm: 'Team match', m_domination: 'Zones', m_gunladder: 'Gun ladder', m_duel: 'Duel', m_elimination: 'Elimination', m_zombies: 'Night shift', m_parcours: 'Parkour', m_tutorial: 'Training',
  md_ffa: 'Eight enter. First to 25 eliminations wins.', md_tdm: 'Four against four, up to 50 eliminations.', md_domination: 'Hold three zones. Holding longer scores more.',
  md_gunladder: 'Every elimination hands you the next weapon. Twelve steps to win.', md_duel: 'One on one, first to ten.', md_elimination: 'One life per round. Six rounds to win.',
  md_zombies: 'Survive the waves, switch on three fuses, beat the boss, get out.', md_parcours: 'Rings and targets against the clock. Your ghost runs with you.', md_tutorial: 'Movement and weapons in three minutes.',

  map_gemeindebau: 'Gemeindebau', map_metro: 'Terminus', map_summit: 'Summit Line', map_yard: 'Yard', map_skydeck: 'Skydeck', map_pier: 'Pier 9', map_academy: 'Academy', map_custom: 'Custom map',
  mapd_gemeindebau: 'Vienna courtyard under construction', mapd_metro: 'Station with moving trains', mapd_summit: 'Cable car station in the snow', mapd_yard: 'Tight halls, lots of wood', mapd_skydeck: 'High-rise roofs and a crane', mapd_pier: 'Containers and open water',
  mapd_custom: 'From the editor', mapd_academy: 'Training ground',

  difficulty: 'Opponents', d_recruit: 'Easy', d_mercenary: 'Medium', d_veteran: 'Hard', time: 'Time of day', t_day: 'Day', t_dusk: 'Dusk', t_night: 'Night', daily_run: 'Course of the day',

  w_ar: 'Assault rifles', w_smg: 'Submachine guns', w_shotgun: 'Shotguns', w_lmg: 'Machine gun', w_dmr: 'Precision', w_sniper: 'Sniper', w_pistol: 'Pistols', primary: 'Primary', secondary: 'Secondary',
  slot_optic: 'Optic', slot_muzzle: 'Muzzle', slot_barrel: 'Barrel', slot_underbarrel: 'Underbarrel', slot_magazine: 'Magazine',
  a_iron: 'Iron sights', a_reflex: 'Reflex sight', a_holo: 'Holo sight', a_mid: '2.6× scope', a_scope: '5.5× scope', a_none: 'Empty', a_suppressor: 'Suppressor', a_compensator: 'Compensator', a_brake: 'Muzzle brake',
  a_standard: 'Standard', a_short: 'Short', a_heavy: 'Heavy', a_laser: 'Laser', a_angled: 'Angled grip', a_vertical: 'Vertical grip', a_fast: 'Fast', a_extended: 'Extended', a_velocity: 'High velocity',
  r_damage: 'Damage', r_fireRate: 'Fire rate', r_range: 'Range', r_control: 'Control', r_mobility: 'Mobility', ttk: 'Time to kill', magazine: 'Magazine', ads_time: 'Aim time', reload_time: 'Reload',
  p_rush: 'Rush', p_precision: 'Precise', p_quiet: 'Quiet', presets: 'Presets', camo: 'Finish', camo_0: 'Factory', camo_1: 'Grey', camo_2: 'Carbon', camo_3: 'Signal', camo_4: 'Gold', camo_need: 'from {n} eliminations', kills_with: '{n} eliminations',

  level: 'Level {n}', xp_left: '{n} XP to go', daily: 'Today', weekly: 'This week', totals: 'All time', history: 'Recent matches', bests: 'Personal bests', no_history: 'Play a match and it shows up here.',
  s_kills: 'Eliminations', s_deaths: 'Deaths', s_kd: 'Ratio', s_acc: 'Accuracy', s_wins: 'Wins', s_matches: 'Matches', s_time: 'Time played', s_streak: 'Longest streak', s_speed: 'Top speed', s_heads: 'Headshots', s_assists: 'Assists', s_round: 'Round', s_score: 'Score', s_name: 'Name', s_ping: 'Ping',
  g_d_kills: 'Eliminate {n} opponents', g_d_heads: '{n} headshot eliminations', g_d_slide: '{n} eliminations while sliding', g_d_air: '{n} eliminations in the air', g_d_wins: 'Win {n} matches', g_d_assists: '{n} assists', g_d_round: 'Night shift: reach round {n}', g_d_matches: 'Play {n} matches',
  g_w_kills: 'Eliminate {n} opponents', g_w_heads: '{n} headshot eliminations', g_w_wins: 'Win {n} matches', g_w_slide: '{n} eliminations while sliding', g_w_round: 'Night shift: reach round {n}',

  tab_controls: 'Controls', tab_video: 'Video', tab_audio: 'Audio', tab_game: 'Game', tab_access: 'Accessibility',
  set_name: 'Name', set_lang: 'Language', auto: 'Automatic', set_sens: 'Mouse sensitivity', set_ads: 'While aiming', set_scope: 'Through a scope', set_pad: 'Controller', set_cm: '{n} cm for a full turn at 800 DPI', set_aim: 'Controller aim assist', set_invert: 'Invert vertical look',
  set_adsToggle: 'Toggle aim instead of holding', set_sprintToggle: 'Toggle sprint instead of holding', set_auto: 'Sprint automatically', set_keys: 'Keys', press_key: 'Press a key', reset: 'Reset', key_conflict: 'Also bound: {name}',
  set_fov: 'Field of view', set_speedfov: 'Widen view with speed', set_quality: 'Graphics', q_low: 'Low', q_medium: 'Medium', q_high: 'High', q_ultra: 'Ultra', set_dynamic: 'Adjust resolution automatically', set_fps: 'Show frame rate', set_zoom: 'Zoom while aiming',
  vol_master: 'Master', vol_sfx: 'Effects', vol_music: 'Music', vol_ui: 'Interface', vol_ambience: 'Ambience', set_mono: 'Mono', set_subs: 'Captions for sounds',
  set_tilt: 'Camera tilt', set_shake: 'Camera shake', set_hitstop: 'Brief stop on hits', set_killcam: 'Replay after death', set_cross: 'Crosshair', c_dynamic: 'Moving', c_static: 'Fixed', c_dot: 'Dot',
  set_motion: 'Reduce motion', set_colors: 'Team colours', cb_default: 'Blue and orange', cb_deuter: 'Deuteranopia', cb_protan: 'Protanopia', cb_tritan: 'Tritanopia', set_contrast: 'High contrast', set_hud: 'HUD size',

  k_forward: 'Forward', k_back: 'Back', k_left: 'Left', k_right: 'Right', k_jump: 'Jump', k_slide: 'Slide', k_dive: 'Dive', k_evade: 'Evade', k_sprint: 'Sprint', k_fire: 'Fire', k_ads: 'Aim', k_reload: 'Reload', k_swap: 'Swap weapon', k_slot1: 'Primary', k_slot2: 'Secondary', k_use: 'Use', k_grenade: 'Grenade', k_ping: 'Mark',
  k_chat1: 'Message 1', k_chat2: 'Message 2', k_chat3: 'Message 3', k_chat4: 'Message 4', k_scores: 'Scoreboard', k_pause: 'Pause', k_loadout: 'Loadout', k_skip: 'Skip', k_inspect: 'Inspect weapon',

  room_new: 'Create room', room_join: 'Join', room_code: 'Room code', room_invite: 'Copy invite', copied: 'Copied', room_leave: 'Leave room', ready: 'Ready', not_ready: 'Not ready', waiting: 'Waiting for the host', connecting: 'Connecting …', free_slot: 'Open', host: 'Host', kick: 'Remove', mute: 'Mute', unmute: 'Unmute',
  room_intro: 'Up to four people. Bots fill the rest.', room_note: 'Devices connect directly. If that fails, traffic goes encrypted through a public relay.',
  l_local: 'same device', l_direct: 'direct', l_relay: 'via relay', e_full: 'The room is full.', e_version: 'You run different versions. Reload the page on both sides.', e_kicked: 'The host removed you.', e_lost: 'Connection lost. Join again with the same code.', new_host: 'The host left. {name} takes over.', rejoin: 'Join again',
  chat_0: 'This way', chat_1: 'Need help', chat_2: 'Nice one', chat_3: 'Got it',

  resume: 'Keep playing', restart: 'Restart', quit: 'Leave match', paused: 'Paused', win: 'You won', lose: 'You lost', draw: 'Draw', over: 'Shift over', escaped: 'You got out', again: 'Play again', to_menu: 'Main menu', to_room: 'Back to room', next_map: 'Next map', earned: '+{n} XP', level_up: 'Reached level {n}', goal_done: 'Done: {name}', camo_new: '{name}: {camo} finish', leader: 'Leading', best: 'Best time', new_best: 'New best time',

  b_go: 'Go', b_lead: 'You lead', b_lost_lead: 'Lead lost', b_one_minute: 'One minute left', b_zone_taken: 'Zone {z} is ours', b_zone_lost: 'Zone {z} lost', b_round: 'Round {n}', b_round_won: 'Round won', b_round_lost: 'Round lost', b_boss: 'The foreman is coming', b_quest: 'New objective', b_quest_done: 'Objective done', b_gate: 'Gate open', b_train: 'Train arriving', b_mutator: '{name}', b_last_alive: 'You are the last one', b_promoted: 'Step {n}', b_demoted: 'One step back', b_downed: '{name} is down', b_revived: '{name} is back up', b_extract: 'To the exit', b_power: '{name}',
  mu_fog: 'Thick fog', mu_sprint: 'They run', mu_headhunter: 'Only heads count', mu_volatile: 'They explode', mu_bounty: 'More points', mu_fragile: 'They are weak',
  pu_max_ammo: 'Full ammo', pu_nuke: 'Clean slate', pu_double: 'Double points', pu_instakill: 'One hit is enough', pu_repair: 'All repaired',
  st_radar: 'Radar', st_supply: 'Resupply', st_overdrive: 'Overdrive',
  q_fuse: 'Switch on fuse {n} of 3', q_hold: 'Hold the position', q_boss: 'Beat the boss', q_extract: 'Everyone to the exit', q_done: 'Done',
  use_fuse: 'Switch on the fuse', use_repair: 'Nail boards', use_gate: 'Open gate', use_revive: 'Help {name} up', use_overclock: 'Overclock weapon', use_ammo: 'Ammo', use_arsenal: 'Random weapon', use_perk_plates: 'Plate vest, double health', use_perk_hands: 'Quick grip, reload faster', use_perk_tempo: 'Pacemaker, higher fire rate', use_perk_run: 'Long run, sprint forever', cost: '{n} points', hold_key: 'hold',
  deny_points: 'Not enough points', deny_max: 'Fully overclocked', deny_owned: 'You already have it', next_wave: 'Next wave in {n}', left: '{n} left', self_revive: 'You are getting up', wait_help: 'Help is coming, hold on', wait_round: 'Back next round', spectate: 'Watching {name}',
  killed_by: 'Eliminated by {name}', back_in: 'Back in {n}', skip_cam: 'skip', kill: 'Eliminated', headshot: 'Headshot', assist: 'Assist', wallbang: 'Through the wall', longshot: 'Long shot', slide_kill: 'Mid-slide', air_kill: 'Mid-air', double: 'Double', triple: 'Triple', multi: '{n} in a row', revenge: 'Payback', reload_hint: 'Reload', low_ammo: 'Low ammo', no_ammo: 'Empty',
  weapon_grenade: 'Grenade', weapon_train: 'Train', weapon_zombie: 'Horde', weapon_blast: 'Explosion', weapon_fall: 'Fall',
  cap_steps: 'Footsteps', cap_shots: 'Gunfire', cap_boom: 'Explosion', cap_glass: 'Glass breaking', cap_train: 'Train', cap_zombie: 'Groaning', cap_boss: 'Roar', cap_reload: 'Reloading', cap_planks: 'Boards breaking',

  run_start: 'Run through the first ring', run_rings: 'Rings', run_targets: 'Targets', run_done: 'Finished', run_ghost: 'Ghost', run_penalty: '+{n} s per missed target', restart_run: 'restart',
  tut_look: 'Look around', tut_move: 'Walk to the gate', tut_sprint: 'Sprint', tut_slide: 'Slide under the barrier', tut_jump: 'Jump the gap', tut_wall: 'Run along the wall: lean into it mid-jump', tut_vault: 'Pull yourself onto the block', tut_shoot: 'Hit three targets', tut_ads: 'Aim and hit the other two', tut_reload: 'Reload', tut_swap: 'Swap to your secondary', tut_grenade: 'Throw a grenade into the circle', tut_evade: 'Evade sideways', tut_done: 'That was everything. Have fun.', tut_skip: 'skip step',

  ed_new: 'New map', ed_save: 'Save', ed_test: 'Test', ed_export: 'Export', ed_import: 'Import', ed_undo: 'Undo', ed_delete: 'Delete', ed_height: 'Height', ed_base: 'Base', ed_width: 'Width', ed_depth: 'Depth', ed_material: 'Material', ed_size: 'Map size', ed_problems: 'Fix before testing', ed_ok: 'Ready to play',
  ed_t_select: 'Select', ed_t_block: 'Block', ed_t_ramp: 'Ramp', ed_t_crate: 'Crates', ed_t_glass: 'Glass', ed_t_spawnA: 'Spawn A', ed_t_spawnB: 'Spawn B', ed_t_zone: 'Zone', ed_t_pad: 'Jump pad', ed_t_tree: 'Tree',
  ed_p_spawns: 'Place at least four spawns per side', ed_p_zones: 'Place exactly three zones', ed_p_reach: '{n} points cannot be reached on foot', ed_p_blocked: '{n} spawns are stuck in a block', ed_bad: 'This file is not a Velocity map.', ed_hint: 'Drag to place or move. Wheel zooms, right button pans.', ed_name: 'Map name',
  webgl: 'Your browser cannot show 3D graphics. Turn on hardware acceleration or use a current browser.', crashed: 'The graphics crashed. Reload the page, your progress is saved.', credits: 'Credits', map_data: 'Building footprints: © OpenStreetMap contributors',
};
