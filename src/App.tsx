/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  Award,
  ChevronDown,
  ChevronUp,
  Clock,
  Music,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ACHIEVEMENT_DEFINITIONS } from './game/achievements';
import {
  AchievementDef,
  GameConfig,
  HudSnapshot,
  SwordCountOption,
  TimeScaleOption,
} from './game/config';
import { GameEngine } from './game/engine';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  kills: 0,
  hp: GameConfig.player.maxHp,
  maxHp: GameConfig.player.maxHp,
  swordReady: GameConfig.swords.defaultCount,
  swordTotal: GameConfig.swords.defaultCount,
  swordBatch: 12,
  difficultyLevel: 1,
  spawnSpeedMultiplier: 1.0,
  elapsedSeconds: 0,
  noDamageSeconds: 0,
  timeScale: 1.0,
  modelsLoaded: false,
  isPaused: false,
  isGameOver: false,
};

const SWORD_TIERS: { count: SwordCountOption; label: string; isFull?: boolean }[] = [
  { count: 12, label: '12把' },
  { count: 36, label: '36把' },
  { count: 108, label: '108把 滿配', isFull: true },
];

const TIME_SCALES: { value: TimeScaleOption; label: string }[] = [
  { value: 1.0, label: '常速 1x' },
  { value: 0.5, label: '緩流 0.5x' },
  { value: 0.2, label: '凝滯 0.2x' },
  { value: 0.05, label: '時停 0.05x' },
];

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedTier, setSelectedTier] = useState<SwordCountOption>(
    GameConfig.swords.defaultCount,
  );
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [bgmMuted, setBgmMuted] = useState(false);
  const [bgmVolume, setBgmVolume] = useState(0.7);
  const [damageFlash, setDamageFlash] = useState(false);
  const [waveToastLevel, setWaveToastLevel] = useState<number | null>(null);
  const [achievementToast, setAchievementToast] = useState<AchievementDef | null>(null);
  const [unlockedIds, setUnlockedIds] = useState<string[]>([]);
  const [showAchievementsModal, setShowAchievementsModal] = useState(false);

  const damageTimerRef = useRef<number>(0);
  const toastTimerRef = useRef<number>(0);
  const achTimerRef = useRef<number>(0);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new GameEngine(container, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onWaveClear: (level) => {
        setWaveToastLevel(level);
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(() => {
          setWaveToastLevel(null);
        }, 1900);
      },
      onPlayerDamaged: () => {
        setDamageFlash(true);
        window.clearTimeout(damageTimerRef.current);
        damageTimerRef.current = window.setTimeout(() => {
          setDamageFlash(false);
        }, 160);
      },
      onAchievementUnlocked: (ach) => {
        setUnlockedIds(engine.achievements.getUnlockedIds());
        setAchievementToast(ach);
        window.clearTimeout(achTimerRef.current);
        achTimerRef.current = window.setTimeout(() => {
          setAchievementToast(null);
        }, 3600);
      },
    });

    engineRef.current = engine;
    setUnlockedIds(engine.achievements.getUnlockedIds());

    const handleDockShortcut = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleDockShortcut);

    return () => {
      window.removeEventListener('keydown', handleDockShortcut);
      window.clearTimeout(damageTimerRef.current);
      window.clearTimeout(toastTimerRef.current);
      window.clearTimeout(achTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectSwordTier = (count: SwordCountOption) => {
    setSelectedTier(count);
    engineRef.current?.setSwordCount(count);
  };

  const handleSelectTimeScale = (scale: TimeScaleOption) => {
    engineRef.current?.setTimeScale(scale);
  };

  const handleTogglePause = () => {
    engineRef.current?.togglePause();
  };

  const handleToggleSfx = () => {
    setSfxMuted((prev) => {
      const next = !prev;
      engineRef.current?.setSfxMuted(next);
      return next;
    });
  };

  const handleToggleBgm = () => {
    setBgmMuted((prev) => {
      const next = !prev;
      engineRef.current?.setBgmMuted(next);
      return next;
    });
  };

  const handleChangeBgmVolume = (vol: number) => {
    setBgmVolume(vol);
    if (vol > 0 && bgmMuted) {
      setBgmMuted(false);
      engineRef.current?.setBgmMuted(false);
    }
    engineRef.current?.setBgmVolume(vol);
  };

  const handleResetAchievements = () => {
    engineRef.current?.achievements.resetAll();
    setUnlockedIds([]);
  };

  const handleRestart = () => {
    setWaveToastLevel(null);
    setDamageFlash(false);
    engineRef.current?.restart();
  };

  const hpRatio = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const isLowHp = hpRatio <= 30;
  const isTimeLawActive = hud.timeScale < 1.0;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#06090e] text-[#e8f7f5]">
      {/* Isolated WebGL Viewport */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 cursor-crosshair"
        aria-label="3D 御劍伏魔戰場"
      />

      {/* Time Law Golden Field Edge Glow */}
      <div
        className="fixed inset-0 pointer-events-none z-10 transition-opacity duration-300"
        style={{
          opacity: isTimeLawActive ? 0.85 : 0,
          background:
            'radial-gradient(circle at center, transparent 58%, rgba(255, 216, 77, 0.18) 100%)',
        }}
      />

      {/* Damage Vignette Flash */}
      <div
        className="fixed inset-0 pointer-events-none z-10 transition-opacity duration-150"
        style={{
          opacity: damageFlash ? 1 : 0,
          background:
            'radial-gradient(circle at center, transparent 48%, rgba(255, 45, 65, 0.58) 100%)',
        }}
      />

      {/* Top HUD Bar */}
      <header className="fixed top-4 left-1/2 -translate-x-1/2 z-20 flex items-stretch gap-3 w-[min(95vw,980px)] pointer-events-none">
        <div className="flex-1 bg-[#0a1016]/88 border border-[#58fcec]/28 rounded-xl px-4 py-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.48)] flex flex-col justify-center gap-1">
          <div className="flex items-center justify-between text-xs tracking-wider text-[#8ea9a8]">
            <span>伏魔積分</span>
            <span className="text-[11px] opacity-80">Score</span>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold tracking-wide text-[#ffd84d] tabular-nums">
            {hud.score.toLocaleString()}
          </div>
        </div>

        <div className="flex-[1.55] bg-[#0a1016]/88 border border-[#58fcec]/28 rounded-xl px-4 py-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.48)] flex flex-col justify-center gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs tracking-wider text-[#8ea9a8] whitespace-nowrap">
              沈青川生命值
            </span>
            <span
              className={`text-sm font-bold tabular-nums whitespace-nowrap ${
                isLowHp ? 'text-[#ff6b7a]' : 'text-[#a7f3d0]'
              }`}
            >
              {isLowHp ? '危急 · ' : ''}
              {hud.hp} / {hud.maxHp}
            </span>
          </div>
          <div className="w-full h-2.5 bg-white/10 rounded-full overflow-hidden border border-white/10">
            <div
              className={`h-full rounded-full transition-[width] duration-200 ease-out ${
                isLowHp
                  ? 'bg-gradient-to-r from-[#b91c1c] to-[#ff4757]'
                  : 'bg-gradient-to-r from-[#10b981] to-[#58fcec]'
              }`}
              style={{ width: `${hpRatio}%` }}
            />
          </div>
        </div>

        <div className="flex-1 bg-[#0a1016]/88 border border-[#58fcec]/28 rounded-xl px-4 py-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.48)] flex flex-col justify-center gap-1">
          <div className="flex items-center justify-between text-xs tracking-wider text-[#8ea9a8]">
            <span>擊殺妖獸</span>
            <span className="text-[11px] opacity-80">Kills</span>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold tracking-wide text-[#58fcec] tabular-nums">
            {hud.kills.toLocaleString()}
          </div>
        </div>
      </header>

      {/* Wave Clear Difficulty Escalation Banner */}
      <div
        className={`fixed top-24 left-1/2 -translate-x-1/2 z-20 pointer-events-none transition-all duration-300 ${
          waveToastLevel !== null
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 -translate-y-2'
        }`}
      >
        <div className="px-8 py-2 bg-[#1e140a]/92 border-y border-[#ffd84d]/60 text-sm sm:text-base font-extrabold tracking-widest text-[#ffd84d] whitespace-nowrap">
          妖群盡滅！難度提升 Lv.{waveToastLevel ?? hud.difficultyLevel}（出怪速度 +15%）
        </div>
      </div>

      {/* Unobtrusive Corner Achievement Notification */}
      <div
        className={`fixed top-24 right-4 z-20 pointer-events-none transition-all duration-300 ${
          achievementToast
            ? 'opacity-100 translate-x-0'
            : 'opacity-0 translate-x-4'
        }`}
      >
        {achievementToast && (
          <div className="bg-[#0d1620]/94 border border-[#ffd84d]/50 rounded-xl px-4 py-3 shadow-[0_10px_28px_rgba(0,0,0,0.6)] flex items-center gap-3 max-w-[300px]">
            <div className="w-8 h-8 rounded-lg bg-[#ffd84d]/15 border border-[#ffd84d]/40 flex items-center justify-center shrink-0 text-[#ffd84d]">
              <Award className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold tracking-wider text-[#ffd84d]">
                達成成就 · {achievementToast.title}
              </div>
              <div className="text-xs text-[#cde5e3] truncate">
                {achievementToast.description}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Unified Collapsible Bottom Control Dock */}
      <div
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(96vw,1060px)] flex flex-col items-center transition-transform duration-200 ease-out ${
          dockCollapsed ? 'translate-y-[calc(100%-24px)]' : 'translate-y-0'
        }`}
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="interactive-ui flex items-center gap-1.5 px-3.5 py-1 text-xs font-medium text-[#a3c2c0] bg-[#0a1016]/92 border border-b-0 border-[#58fcec]/28 rounded-t-lg hover:text-[#58fcec] transition-colors cursor-pointer whitespace-nowrap"
          title="收合或展開控制列 (快捷鍵 H)"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>展開陣列</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>收合陣列</span>
            </>
          )}
        </button>

        <div className="interactive-ui w-full bg-[#0a1016]/92 border border-[#58fcec]/28 rounded-xl px-4 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.68)] flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Sword Formation Scale */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#8ea9a8] whitespace-nowrap shrink-0">
                劍陣
              </span>
              <div className="flex items-center gap-1 p-1 bg-white/5 border border-white/10 rounded-lg">
                {SWORD_TIERS.map((tier) => {
                  const isActive = selectedTier === tier.count;
                  return (
                    <button
                      key={tier.count}
                      type="button"
                      onClick={() => handleSelectSwordTier(tier.count)}
                      className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isActive
                          ? tier.isFull
                            ? 'bg-gradient-to-r from-[#ffd84d] to-[#f39c12] text-[#1c1000]'
                            : 'bg-gradient-to-r from-[#58fcec] to-[#1fb8a6] text-[#041715]'
                          : 'text-[#cde5e3] hover:bg-white/10'
                      }`}
                    >
                      {tier.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Han Li Time Law Speed Control */}
            <div className="flex items-center gap-2">
              <span
                className="flex items-center gap-1 text-xs text-[#ffd84d] whitespace-nowrap shrink-0"
                title="沈青川時間法則：操控妖獸移動與動作流速 (快捷鍵 T 或右鍵)"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>時間法則</span>
              </span>
              <div className="flex items-center gap-1 p-1 bg-white/5 border border-white/10 rounded-lg">
                {TIME_SCALES.map((ts) => {
                  const isActive = hud.timeScale === ts.value;
                  return (
                    <button
                      key={ts.value}
                      type="button"
                      onClick={() => handleSelectTimeScale(ts.value)}
                      className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isActive
                          ? ts.value < 1.0
                            ? 'bg-gradient-to-r from-[#ffd84d] to-[#d97706] text-[#1c1000]'
                            : 'bg-white/20 text-[#e8f7f5]'
                          : 'text-[#a3c2c0] hover:bg-white/10'
                      }`}
                    >
                      {ts.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Audio (BGM Mute + Volume / SFX), Achievements, Pause */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center gap-1.5 px-2 h-8 rounded-lg border border-[#58fcec]/25 bg-white/5">
                <button
                  type="button"
                  onClick={handleToggleBgm}
                  className={`flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    bgmMuted || bgmVolume === 0 ? 'text-[#8ea9a8]' : 'text-[#58fcec]'
                  }`}
                  aria-label={bgmMuted ? '開啟背景音樂' : '靜音背景音樂'}
                  title={bgmMuted ? '開啟背景音樂' : '靜音背景音樂'}
                >
                  <Music className="w-3.5 h-3.5" />
                  <span>{bgmMuted || bgmVolume === 0 ? '音樂關' : '音樂開'}</span>
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={bgmMuted ? 0 : bgmVolume}
                  onChange={(e) => handleChangeBgmVolume(parseFloat(e.target.value))}
                  aria-label="背景音樂音量"
                  title={`背景音樂音量 ${Math.round((bgmMuted ? 0 : bgmVolume) * 100)}%`}
                  className="w-14 h-1 accent-[#58fcec] cursor-pointer"
                />
              </div>

              <button
                type="button"
                onClick={handleToggleSfx}
                className={`flex items-center justify-center w-8 h-8 rounded-lg border transition-colors cursor-pointer ${
                  sfxMuted
                    ? 'border-white/15 bg-white/5 text-[#8ea9a8]'
                    : 'border-[#58fcec]/30 bg-[#58fcec]/10 text-[#58fcec]'
                }`}
                aria-label={sfxMuted ? '開啟音效' : '靜音音效'}
                title={sfxMuted ? '開啟音效' : '靜音音效'}
              >
                {sfxMuted ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowAchievementsModal(true)}
                className="flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[#ffd84d]/35 bg-[#ffd84d]/10 text-[#ffd84d] text-xs font-bold hover:bg-[#ffd84d]/20 transition-colors cursor-pointer whitespace-nowrap tabular-nums"
                title="檢視伏魔成就"
              >
                <Award className="w-3.5 h-3.5" />
                <span>
                  {unlockedIds.length}/{ACHIEVEMENT_DEFINITIONS.length}
                </span>
              </button>

              <button
                type="button"
                onClick={handleTogglePause}
                className={`flex items-center gap-1 px-3.5 h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  hud.isPaused
                    ? 'bg-gradient-to-r from-[#ffd84d] to-[#e67e22] text-[#1c1000]'
                    : 'border border-[#58fcec]/38 bg-[#101822] text-[#58fcec] hover:bg-[#58fcec]/15'
                }`}
                title="快捷鍵：P / 空白鍵 / Esc"
              >
                {hud.isPaused ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>繼續</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>暫停</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Unboxed Telemetry & Controls Hint Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-xs text-[#8ea9a8] tabular-nums">
            <div className="flex flex-wrap items-center gap-2.5">
              <span>
                難度 <strong className="text-[#ffd84d]">Lv.{hud.difficultyLevel}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                出怪速率 <strong className="text-[#ffd84d]">{hud.spawnSpeedMultiplier.toFixed(2)}x</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                護體飛劍{' '}
                <strong className="text-[#58fcec]">
                  {hud.swordReady} / {hud.swordTotal}
                </strong>{' '}
                (單發 {hud.swordBatch})
              </span>
              <span aria-hidden="true">·</span>
              <span>
                連續無傷 <strong className="text-[#a7f3d0]">{hud.noDamageSeconds}s</strong>
              </span>
            </div>

            <div className="text-[#a3c2c0] whitespace-nowrap">
              {!hud.modelsLoaded ? 'GLB 模型載入中 · ' : ''}
              左鍵施放劍訣 · 右鍵或 T 時間法則 · P / Space 暫停
            </div>
          </div>
        </div>
      </div>

      {/* Achievements Modal */}
      {showAchievementsModal && (
        <div className="interactive-ui fixed inset-0 z-40 flex items-center justify-center bg-[#04080e]/70">
          <div className="w-[min(92vw,440px)] bg-[#0c141c]/96 border border-[#ffd84d]/35 rounded-2xl p-6 shadow-[0_24px_60px_rgba(0,0,0,0.8)]">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-[#ffd84d]">
                <Award className="w-5 h-5" />
                <h2 className="text-lg font-extrabold tracking-wider">
                  伏魔修仙成就 ({unlockedIds.length}/{ACHIEVEMENT_DEFINITIONS.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAchievementsModal(false)}
                className="p-1.5 rounded-lg text-[#8ea9a8] hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="關閉成就視窗"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2.5 mb-5">
              {ACHIEVEMENT_DEFINITIONS.map((ach) => {
                const isUnlocked = unlockedIds.includes(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`rounded-xl px-4 py-3 border transition-colors ${
                      isUnlocked
                        ? 'bg-[#ffd84d]/10 border-[#ffd84d]/40'
                        : 'bg-white/5 border-white/10 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-bold ${
                          isUnlocked ? 'text-[#ffd84d]' : 'text-[#cde5e3]'
                        }`}
                      >
                        {ach.title}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          isUnlocked ? 'text-[#58fcec]' : 'text-[#8ea9a8]'
                        }`}
                      >
                        {isUnlocked ? '已達成' : '未達成'}
                      </span>
                    </div>
                    <p className="text-xs text-[#8ea9a8] mt-0.5">{ach.description}</p>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleResetAchievements}
                className="px-3 py-2 rounded-lg text-xs font-medium text-[#8ea9a8] hover:text-white border border-white/10 hover:bg-white/5 cursor-pointer"
              >
                重設紀錄
              </button>
              <button
                type="button"
                onClick={() => setShowAchievementsModal(false)}
                className="px-5 py-2 rounded-lg text-xs font-bold text-[#051614] bg-gradient-to-r from-[#58fcec] to-[#20c997] cursor-pointer"
              >
                返回戰場
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {hud.isPaused && !hud.isGameOver && (
        <div className="interactive-ui fixed inset-0 z-30 flex items-center justify-center bg-[#04080e]/68">
          <div className="w-[min(90vw,380px)] bg-[#0c141c]/95 border border-[#58fcec]/35 rounded-2xl p-8 text-center shadow-[0_20px_50px_rgba(0,0,0,0.75)]">
            <h2 className="text-2xl font-extrabold tracking-[0.2em] text-[#58fcec] mb-2">
              劍陣封靈・暫停中
            </h2>
            <p className="text-xs text-[#8ea9a8] mb-6">
              點擊下方按鈕或按 P / 空白鍵 / Esc 繼續伏魔
            </p>
            <button
              type="button"
              onClick={handleTogglePause}
              className="w-full py-3 px-6 rounded-xl text-sm font-bold tracking-widest text-[#051614] bg-gradient-to-r from-[#58fcec] to-[#20c997] hover:brightness-105 transition-all cursor-pointer"
            >
              繼續御劍
            </button>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {hud.isGameOver && (
        <div className="interactive-ui fixed inset-0 z-40 flex items-center justify-center bg-[#04080c]/72">
          <div className="w-[min(90vw,440px)] bg-[#0e161e]/95 border border-[#58fcec]/35 rounded-2xl p-8 text-center shadow-[0_24px_64px_rgba(0,0,0,0.8)]">
            <div className="text-xs tracking-[0.25em] text-[#ff4757] font-bold mb-1.5">
              陣破靈竭
            </div>
            <h2 className="text-3xl font-extrabold tracking-wider text-[#e8f7f5] mb-6">
              沈青川重傷遁走
            </h2>

            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="col-span-2 bg-white/5 border border-white/10 rounded-xl p-4">
                <div className="text-xs text-[#8ea9a8] mb-1">最終伏魔積分</div>
                <div className="text-3xl font-extrabold text-[#ffd84d] tabular-nums">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
                <div className="text-xs text-[#8ea9a8] mb-1">擊殺妖獸數</div>
                <div className="text-2xl font-extrabold text-[#58fcec] tabular-nums">
                  {hud.kills.toLocaleString()}
                </div>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
                <div className="text-xs text-[#8ea9a8] mb-1">最高難度 · 堅守</div>
                <div className="text-xl font-extrabold text-[#58fcec] tabular-nums">
                  Lv.{hud.difficultyLevel} · {hud.elapsedSeconds}s
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRestart}
              className="w-full py-3.5 px-6 rounded-xl text-base font-bold tracking-widest text-[#051614] bg-gradient-to-r from-[#58fcec] to-[#20c997] hover:brightness-105 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>重新開始</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
