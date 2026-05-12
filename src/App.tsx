/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  RefreshCw, Info, XCircle, Delete, 
  Download, Share2, HelpCircle,
  Volume2, VolumeX
} from 'lucide-react';
import html2canvas from 'html2canvas';
import { WORDS } from './words';
import { cn } from './lib/utils';

// --- Types ---
type LetterStatus = 'correct' | 'present' | 'absent' | 'unused';

interface LetterEvaluation {
  letter: string;
  status: LetterStatus;
}

const KEYBOARD_LAYOUT = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK']
];

// --- Audio Service (Web Audio API) ---
class AudioService {
  private ctx: AudioContext | null = null;
  private enabled: boolean = true;

  constructor() {
    if (typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
  }

  setEnabled(val: boolean) { this.enabled = val; }

  private playTone(freq: number, type: OscillatorType, duration: number, volume: number = 0.1) {
    if (!this.ctx || !this.enabled) return;
    try {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      gain.gain.setValueAtTime(volume, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch (e) {
      console.error("Audio error", e);
    }
  }

  playClick() { this.playTone(800, 'sine', 0.1); }
  playEnter() { this.playTone(600, 'sine', 0.15); }
  playBack() { this.playTone(400, 'sine', 0.1); }
  playWin() {
    [440, 554, 659, 880].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'triangle', 0.5, 0.1), i * 150);
    });
  }
  playLoss() {
    [300, 250, 200].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'sawtooth', 0.6, 0.05), i * 200);
    });
  }
}

const audio = new AudioService();

export default function App() {
  // --- State ---
  const [solution, setSolution] = useState('');
  const [guesses, setGuesses] = useState<string[]>([]);
  const [currentGuess, setCurrentGuess] = useState('');
  const [gameOver, setGameOver] = useState(false);
  const [won, setWon] = useState(false);
  const [hintUsed, setHintUsed] = useState(false);
  const [showMessage, setShowMessage] = useState<string | null>(null);
  const [showInstructions, setShowInstructions] = useState(false);
  const [startTime, setStartTime] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('wordle_sound');
      return saved !== 'false';
    }
    return true;
  });

  const boardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    audio.setEnabled(soundEnabled);
    localStorage.setItem('wordle_sound', String(soundEnabled));
  }, [soundEnabled]);

  const toggleSound = () => setSoundEnabled(prev => !prev);

  // --- Initialization ---
  const initGame = useCallback(() => {
    const word = WORDS[Math.floor(Math.random() * WORDS.length)].toUpperCase();
    setSolution(word);
    setGuesses([]);
    setCurrentGuess('');
    setGameOver(false);
    setWon(false);
    setHintUsed(false);
    setStartTime(Date.now());
  }, []);

  useEffect(() => {
    initGame();
  }, [initGame]);

  // --- Game Actions ---
  const handleWin = () => {
    setWon(true);
    setGameOver(true);
    audio.playWin();
  };

  const onKeyPress = (key: string) => {
    if (gameOver) return;

    if (key === 'ENTER') {
      audio.playEnter();
      if (currentGuess.length < 5) {
        setShowMessage("Too short!");
        setTimeout(() => setShowMessage(null), 2000);
        return;
      }
      
      const newGuesses = [...guesses, currentGuess];
      setGuesses(newGuesses);
      setCurrentGuess('');

      if (currentGuess === solution) {
        handleWin();
      } else if (newGuesses.length >= 6) {
        setGameOver(true);
        audio.playLoss();
      }
    } else if (key === 'BACK' || key === 'BACKSPACE') {
      audio.playBack();
      setCurrentGuess(prev => prev.slice(0, -1));
    } else if (currentGuess.length < 5 && /^[A-Z]$/.test(key)) {
      audio.playClick();
      setCurrentGuess(prev => prev + key);
    }
  };

  // Keyboard support
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toUpperCase();
      if (key === 'ENTER' || key === 'BACKSPACE' || /^[A-Z]$/.test(key)) {
        onKeyPress(key);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onKeyPress]);

  const useHint = () => {
    setHintUsed(true);
    setShowMessage(`Hint: starts with ${solution[0]}`);
    setTimeout(() => setShowMessage(null), 3000);
  };

  // --- Share as Image ---
  const shareScore = async () => {
    if (!boardRef.current) return;
    
    const shareCard = document.createElement('div');
    shareCard.style.position = 'absolute';
    shareCard.style.top = '-9999px';
    shareCard.style.padding = '40px';
    shareCard.style.backgroundColor = '#020617';
    shareCard.style.color = '#ffffff';
    shareCard.style.fontFamily = 'sans-serif';
    shareCard.style.textAlign = 'center';
    shareCard.style.borderRadius = '20px';
    
    const title = document.createElement('h1');
    title.innerText = "LEXIFLOW UNLIMITED";
    title.style.fontSize = '24px';
    title.style.marginBottom = '20px';
    shareCard.appendChild(title);
    
    const boardClone = boardRef.current.cloneNode(true) as HTMLElement;
    boardClone.style.display = 'inline-block';
    shareCard.appendChild(boardClone);
    
    const footer = document.createElement('div');
    footer.style.marginTop = '20px';
    footer.style.fontSize = '14px';
    footer.innerHTML = `
      <p>Result: ${won ? guesses.length : 'X'}/6</p>
      <p>Time: ${((Date.now() - startTime) / 1000).toFixed(1)}s</p>
    `;
    shareCard.appendChild(footer);
    
    document.body.appendChild(shareCard);
    const canvas = await html2canvas(shareCard, { backgroundColor: '#020617', scale: 2 });
    document.body.removeChild(shareCard);

    const link = document.createElement('a');
    link.download = `lexiflow_score.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setShowMessage("Score Downloaded!");
    setTimeout(() => setShowMessage(null), 2000);
  };

  // --- Rendering Helpers ---
  const getEvaluations = (guess: string, sol: string): LetterEvaluation[] => {
    const evaluation: LetterEvaluation[] = Array(guess.length).fill(null).map((_, i) => ({
      letter: guess[i],
      status: 'absent'
    }));
    const solChars = sol.split('');
    const guessChars = guess.split('');

    guessChars.forEach((char, i) => {
      if (char === solChars[i]) {
        evaluation[i].status = 'correct';
        solChars[i] = '_';
      }
    });

    guessChars.forEach((char, i) => {
      if (evaluation[i].status !== 'correct') {
        const foundIndex = solChars.indexOf(char);
        if (foundIndex !== -1) {
          evaluation[i].status = 'present';
          solChars[foundIndex] = '_';
        }
      }
    });

    return evaluation;
  };

  const usedLetters = (() => {
    const statuses: Record<string, LetterStatus> = {};
    guesses.forEach(guess => {
      getEvaluations(guess, solution).forEach(({ letter, status }) => {
        const cur = statuses[letter];
        if (status === 'correct') statuses[letter] = 'correct';
        else if (status === 'present' && cur !== 'correct') statuses[letter] = 'present';
        else if (status === 'absent' && !cur) statuses[letter] = 'absent';
      });
    });
    return statuses;
  })();

  return (
    <div className="min-h-screen bg-[#020617] text-white flex flex-col items-center p-4">
      {/* Top Banner Ad Placeholder */}
      <div className="w-full max-w-lg h-16 bg-[#0f172a] flex items-center justify-center border border-slate-800 text-[10px] text-slate-500 mb-4 rounded-md">
        ADVERTISEMENT
      </div>

      <header className="w-full max-w-lg border-b border-slate-800 py-1.5 mb-2 flex justify-between items-center px-2">
        <h1 className="text-lg font-black tracking-[0.2em] text-cyan-400">LEXIFLOW</h1>
        <div className="flex gap-3">
           <button onClick={toggleSound} title="Toggle Sound">
             {soundEnabled ? <Volume2 className="w-4 h-4 opacity-70 hover:opacity-100 transition-opacity text-cyan-400" /> : <VolumeX className="w-4 h-4 opacity-30 hover:opacity-100 transition-opacity" />}
           </button>
           <button onClick={() => setShowInstructions(true)}><Info className="w-4 h-4 opacity-70 hover:opacity-100 transition-opacity text-slate-400" /></button>
           <button onClick={() => initGame()}><RefreshCw className="w-4 h-4 opacity-70 hover:opacity-100 transition-opacity text-slate-400" /></button>
        </div>
      </header>

      <main className="flex-grow flex flex-col items-center w-full max-w-lg relative mb-2">
        <AnimatePresence>
          {showMessage && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute -top-1 z-50 bg-cyan-500 text-white px-3 py-1 rounded-full font-bold text-xs shadow-lg">
              {showMessage}
            </motion.div>
          )}
        </AnimatePresence>

        <div ref={boardRef} className="grid gap-1 mt-2 p-1">
           {[...Array(6)].map((_, i) => {
             const guess = guesses[i];
             const isCurrent = i === guesses.length;
             const letters = isCurrent ? currentGuess : (guess || '');
             
             return (
               <div key={i} className="flex gap-1">
                  {[...Array(5)].map((_, j) => {
                    const l = letters[j] || '';
                    let s: LetterStatus = 'unused';
                    if (guess) s = getEvaluations(guess, solution)[j].status;
                    
                    return (
                      <div 
                        key={j}
                        className={cn(
                          "w-10 h-10 sm:w-12 sm:h-12 border-2 flex items-center justify-center text-xl font-black uppercase transition-all duration-300",
                          s === 'unused' ? (l ? "border-slate-400 bg-slate-800/30" : "border-slate-700 bg-slate-900/50") : "border-transparent text-white",
                          s === 'correct' && "bg-cyan-500 rounded-md", 
                          s === 'present' && "bg-rose-500 rounded-md", 
                          s === 'absent' && "bg-slate-800 rounded-md"
                        )}
                      >
                        {l}
                      </div>
                    );
                  })}
               </div>
             );
           })}
        </div>
      </main>

      <footer className="w-full max-w-lg mt-auto">
         <div className="flex justify-center mb-3">
            <button 
              onClick={useHint} 
              className="flex items-center gap-1.5 bg-[#0f172a] border border-slate-700 px-4 py-1.5 rounded-full hover:bg-slate-800 transition-all active:scale-95"
            >
              <HelpCircle className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">Hint</span>
            </button>
         </div>

         <div className="grid gap-1 select-none px-1">
            {KEYBOARD_LAYOUT.map((row, i) => (
              <div key={i} className="flex justify-center gap-0.5">
                 {row.map(k => {
                   const st = usedLetters[k] || 'unused';
                   const isSp = k === 'ENTER' || k === 'BACK';
                   return (
                     <button 
                      key={k} 
                      onClick={() => onKeyPress(k)}
                      className={cn(
                        "h-11 flex items-center justify-center rounded-md font-bold transition-all active:scale-90 shadow-sm",
                        isSp ? "px-2 bg-slate-700 text-[10px]" : "w-8 sm:w-9 bg-slate-700 text-xs",
                        st === 'correct' && "bg-cyan-500", st === 'present' && "bg-rose-500", st === 'absent' && "bg-slate-900 text-slate-600"
                      )}
                     >
                       {k === 'BACK' ? <Delete className="w-4 h-4" /> : k}
                     </button>
                   );
                 })}
              </div>
            ))}
         </div>

         {/* Bottom Banner Ad Placeholder */}
         <div className="w-full h-16 bg-[#0f172a] flex items-center justify-center border border-slate-800 text-[10px] text-slate-500 mt-6 rounded-md">
           ADVERTISEMENT
         </div>
      </footer>

      {/* --- Game Over --- */}
      {gameOver && (
        <div className="fixed inset-0 bg-slate-950/90 flex items-center justify-center z-[150] p-6 backdrop-blur-md">
           <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-slate-900 border border-slate-800 p-8 rounded-2xl w-full max-w-xs text-center shadow-2xl">
              <h2 className="text-2xl font-black mb-2">{won ? "GENIUS!" : "GAME OVER"}</h2>
              {!won && <p className="text-slate-500 text-xs mb-1 uppercase tracking-widest">The word was</p>}
              <p className={cn("text-3xl font-black tracking-widest mb-8", won ? "text-cyan-400" : "text-rose-400")}>{solution}</p>
              
              <div className="flex flex-col gap-3">
                <button 
                  onClick={shareScore} 
                  className="w-full py-3 bg-cyan-500 text-white rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-cyan-600 transition-colors"
                >
                  <Download className="w-4 h-4" /> SAVE PERFORMANCE
                </button>
                <button 
                  onClick={() => initGame()} 
                  className="w-full py-3 bg-white text-slate-950 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-slate-200 transition-colors"
                >
                  <RefreshCw className="w-4 h-4" /> PLAY AGAIN
                </button>
              </div>
           </motion.div>
        </div>
      )}

      {/* --- Instructions --- */}
      {showInstructions && (
        <div className="fixed inset-0 bg-slate-950/95 z-[300] flex items-center justify-center p-6">
           <div className="w-full max-w-sm">
              <div className="flex justify-between mb-8">
                <h2 className="text-2xl font-black text-cyan-400">HOW TO PLAY</h2>
                <button onClick={() => setShowInstructions(false)}><XCircle className="text-slate-500 hover:text-white transition-colors" /></button>
              </div>
              <div className="space-y-6 text-sm">
                 <p>Guess the word in 6 tries.</p>
                 <div className="space-y-4">
                    <div className="flex gap-4"><div className="w-10 h-10 border border-slate-700 bg-cyan-500 rounded-lg flex items-center justify-center font-bold">W</div><div className="flex-1 flex items-center">Correct spot</div></div>
                    <div className="flex gap-4"><div className="w-10 h-10 border border-slate-700 bg-rose-500 rounded-lg flex items-center justify-center font-bold">I</div><div className="flex-1 flex items-center">Wrong spot</div></div>
                    <div className="flex gap-4"><div className="w-10 h-10 border border-slate-700 bg-slate-800 rounded-lg flex items-center justify-center font-bold">U</div><div className="flex-1 flex items-center">Not in word</div></div>
                 </div>
              </div>
              <button 
                onClick={() => setShowInstructions(false)} 
                className="w-full mt-12 py-4 bg-cyan-500 text-white font-bold uppercase tracking-widest text-xs rounded-xl shadow-lg shadow-cyan-500/20"
              >
                Start Playing
              </button>
           </div>
        </div>
      )}
    </div>
  );
}
