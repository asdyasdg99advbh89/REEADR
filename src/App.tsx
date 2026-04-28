/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  Settings as SettingsIcon, 
  FileText, 
  Upload, 
  Moon, 
  Sun,
  ChevronLeft,
  BookOpen,
  Monitor,
  Home,
  CheckCircle2,
  Zap,
  EyeOff
} from 'lucide-react';
import { useDropzone, type DropzoneOptions } from 'react-dropzone';
import { motion, AnimatePresence, animate, useScroll, useTransform, useMotionValueEvent } from 'motion/react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle 
} from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Progress } from '@/components/ui/progress';

import { ORPDisplay } from '@/src/components/ORPDisplay';
import { cleanText, formatTime } from '@/src/lib/reader-utils';
import { processFile } from '@/src/lib/file-processor';
import { cn } from '@/lib/utils';

const FONTS = [
  { name: 'Sans', value: 'var(--font-sans)', label: 'Default Sans' },
  { name: 'Serif', value: 'Georgia, serif', label: 'Classic Serif' },
  { name: 'Mono', value: 'var(--font-mono)', label: 'Monospace' },
  { name: 'Dyslexic', value: 'OpenDyslexic, sans-serif', label: 'OpenDyslexic' },
];

// RSVP Parallax Section Component
const RSVPSection: React.FC<{ containerRef?: React.RefObject<HTMLDivElement | null> }> = ({ containerRef }) => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    container: containerRef || undefined,
    offset: ["start end", "end start"]
  });

  const words = ["HI!", "THIS", "IS", "REALLY", "EASY", "TO", "READ", "RIGHT?", "WITHOUT", "HAVING", "TO", "MOVE", "YOUR", "EYES,", "YOU", "CAN", "READ", "AS", "FAST", "AS", "YOU", "CAN", "THINK.", "PRETTY", "COOL", "HEY?"];
  const wordIndex = useTransform(scrollYProgress, [0.25, 0.75], [0, words.length - 1]);
  
  const [activeIdx, setActiveIdx] = useState(0);
  
  useMotionValueEvent(wordIndex, "change", (latest) => {
    const idx = Math.round(latest);
    if (!isNaN(idx) && idx >= 0 && idx < words.length) {
      setActiveIdx(idx);
    }
  });

  const currentWord = words[activeIdx] || words[0];
  const mid = Math.floor(currentWord.length / 3);
  const left = currentWord.substring(0, mid);
  const orp = currentWord[mid];
  const right = currentWord.substring(mid + 1);

  const opacity = useTransform(scrollYProgress, [0, 0.1, 0.9, 1], [0, 1, 1, 0]);

  return (
    <motion.div ref={sectionRef} className="h-[500vh] relative">
      <div className="sticky top-0 h-screen flex flex-col items-center justify-center overflow-hidden">
        <motion.div 
          style={{ opacity }}
          className="text-center w-full px-10"
        >
          <div className="relative flex items-center justify-center font-mono font-bold tracking-tighter overflow-visible text-[8vw] leading-none">
              <div className="absolute left-1/3 -translate-x-1/2 flex items-center justify-center whitespace-pre tabular-nums">
                <span className="text-primary">{orp}</span>
                <span className="absolute right-full pr-[0.1em] text-foreground text-right">{left}</span>
                <span className="absolute left-full pl-[0.1em] text-foreground text-left">{right}</span>
              </div>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
};

export default function App() {
  // State
  const [words, setWords] = useState<string[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [wpm, setWpm] = useState(300);
  const [fontSize, setFontSize] = useState(110); // Updated default font size for theme
  const [fontFamily, setFontFamily] = useState(FONTS[2].value); // Default to Mono for theme
  const [theme, setTheme] = useState<'dark' | 'light'>('light'); // Default to Light as per theme
  const [viewMode, setViewMode] = useState<'rsvp' | 'text'>('rsvp');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isAutoScrolling, setIsAutoScrolling] = useState(true);
  const [isFocusMode, setIsFocusMode] = useState(false);

  // Refs
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const readerScrollRef = useRef<HTMLDivElement>(null);
  const activeWordRef = useRef<HTMLSpanElement>(null);
  const autoScrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const scrollYRef = useRef<number>(0);
  const lastRafTimeRef = useRef<number>(0);
  const lastStateUpdateTimeRef = useRef<number>(0);
  const wordOffsetsRef = useRef<number[]>([]);
  const isPlayingRef = useRef<boolean>(false);

  // Sync ref with state for use in RAF without capturing stale state
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // Pre-calculate word offsets whenever words or font settings change
  useEffect(() => {
    if (viewMode !== 'text' || words.length === 0 || !readerScrollRef.current) return;
    
    // We need to wait for a bit for the layout to finish
    const timer = setTimeout(() => {
      const container = readerScrollRef.current;
      if (!container) return;
      const wordElements = container.querySelectorAll('.tele-word');
      const offsets = Array.from(wordElements).map(el => (el as HTMLElement).offsetTop);
      wordOffsetsRef.current = offsets;
      
      // Also sync initial scroll pos to current index
      if (offsets[currentIndex] !== undefined) {
        scrollYRef.current = Math.max(0, offsets[currentIndex] - (container.clientHeight / 2));
        if (teleContentRef.current) {
          teleContentRef.current.style.transform = `translateY(${-scrollYRef.current}px)`;
        }
      }
    }, 100);
    
    return () => clearTimeout(timer);
  }, [words, viewMode, fontSize, fontFamily]);

  // Update last word time whenever index changes to anchor the interpolation (RSVP ONLY)
  useEffect(() => {
    if (viewMode === 'rsvp') {
      lastRafTimeRef.current = performance.now();
    }
  }, [currentIndex, viewMode]);

  // Playback logic
  const nextWord = useCallback(() => {
    setCurrentIndex((prev) => {
      if (prev >= words.length - 1) {
        setIsPlaying(false);
        return prev;
      }
      return prev + 1;
    });
  }, [words.length]);

  // RSVP Mode Timing Logic (Teleprompter uses RAF)
  useEffect(() => {
    if (viewMode === 'rsvp' && isPlaying && currentIndex < words.length - 1) {
      const delay = (60 / wpm) * 1000;
      timerRef.current = setTimeout(nextWord, delay);
    } else {
      if (timerRef.current) clearTimeout(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isPlaying, currentIndex, wpm, words.length, nextWord, viewMode]);

  const onReset = useCallback(() => {
    setWords([]);
    setFileName('');
    setCurrentIndex(0);
    setIsPlaying(false);
    scrollYRef.current = 0;
  }, []);

  // File handling
  const landingScrollRef = useRef<HTMLDivElement>(null);

  const handleFileDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const { text, name } = await processFile(file);
      const cleanedWords = cleanText(text);
      if (cleanedWords.length === 0) {
        throw new Error('This file seems empty or could not be read as text.');
      }
      setWords(cleanedWords);
      setFileName(name);
      setCurrentIndex(0);
      setIsPlaying(false);
    } catch (error: any) {
      console.error('Error processing file:', error);
      setErrorMsg(error.message || 'An unexpected error occurred while reading the file.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const dropzoneOptions: any = { 
    onDrop: handleFileDrop,
    accept: {
      'text/*': ['.txt', '.md', '.text'],
      'application/pdf': ['.pdf'],
      'application/epub+zip': ['.epub'],
      'application/octet-stream': ['.epub', '.pdf']
    },
    multiple: false
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone(dropzoneOptions as any);

  // Optimized Teleprompter Scroll Logic
  const teleContentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (viewMode !== 'text' || !isPlaying || !isAutoScrolling || !readerScrollRef.current || !teleContentRef.current) return;

    const container = readerScrollRef.current;
    const content = teleContentRef.current;
    let rafId: number;
    lastRafTimeRef.current = performance.now();

    const offsets = wordOffsetsRef.current;
    const totalWords = words.length;
    let localIndex = 0;
    
    // Initial index sync
    const readingLineStart = scrollYRef.current + (container.clientHeight / 2);
    for (let i = 0; i < offsets.length; i++) {
      if (offsets[i] >= readingLineStart) {
        localIndex = i;
        break;
      }
    }

    // Precise Speed Calculation
    let pixelsPerWord = 30; 
    if (offsets.length > 1) {
      const totalVerticalDist = offsets[offsets.length - 1] - offsets[0];
      pixelsPerWord = totalVerticalDist / (totalWords - 1);
    }

    const update = (time: number) => {
      if (!isPlayingRef.current) return;

      const deltaTime = time - lastRafTimeRef.current;
      lastRafTimeRef.current = time;

      if (deltaTime <= 0 || deltaTime > 100) { // Guard against background tab suspension
        rafId = requestAnimationFrame(update);
        return;
      }

      // 1. Calculate Pixels Per Second
      const wordsPerSecond = wpm / 60;
      const pixelsPerSecond = wordsPerSecond * pixelsPerWord;

      // 2. Continuous scroll increment
      scrollYRef.current += (pixelsPerSecond * deltaTime) / 1000;

      // 3. Sub-pixel smooth transform
      content.style.transform = `translateY(${-scrollYRef.current}px)`;

      // 4. Heavy state updates (Progress/Index) throttled aggressively while playing
      const now = performance.now();
      if (now - lastStateUpdateTimeRef.current > 200) {
        const readingLineY = scrollYRef.current + (container.clientHeight / 2);
        
        let closestIdx = localIndex;
        let minDiff = Infinity;
        const searchRange = Math.min(offsets.length, 300);
        const start = Math.max(0, localIndex - searchRange);
        const end = Math.min(offsets.length - 1, localIndex + searchRange);
        
        for (let i = start; i <= end; i++) {
          const diff = Math.abs(offsets[i] - readingLineY);
          if (diff < minDiff) {
            minDiff = diff;
            closestIdx = i;
          }
        }
        
        if (closestIdx !== localIndex) {
          localIndex = closestIdx;
          setCurrentIndex(closestIdx);
        }
        lastStateUpdateTimeRef.current = now;
      }

      // Stop condition
      if (scrollYRef.current >= content.scrollHeight - 20) {
        setIsPlaying(false);
        return;
      }
      
      rafId = requestAnimationFrame(update);
    };

    rafId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isAutoScrolling, viewMode, wpm, words.length]);

  const handleUserWheel = useCallback((e: React.WheelEvent) => {
    if (isPlaying) {
      setIsAutoScrolling(false);
      if (autoScrollTimeoutRef.current) clearTimeout(autoScrollTimeoutRef.current);
      autoScrollTimeoutRef.current = setTimeout(() => setIsAutoScrolling(true), 2000);
    }
    
    scrollYRef.current = Math.max(0, scrollYRef.current + e.deltaY);
    if (teleContentRef.current) {
      teleContentRef.current.style.transform = `translateY(${-scrollYRef.current}px)`;
    }
  }, [isPlaying]);

  const handleUserTouchMove = useCallback((e: React.TouchEvent) => {
    // Basic touch support could be added here, but wheel covers most desktop use cases
    // For now just stop the auto-scroll
    if (isPlaying) {
      setIsAutoScrolling(false);
      if (autoScrollTimeoutRef.current) clearTimeout(autoScrollTimeoutRef.current);
      autoScrollTimeoutRef.current = setTimeout(() => setIsAutoScrolling(true), 2000);
    }
  }, [isPlaying]);

  // Theme application
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);
  // For now let's just use system fallbacks or a common sans-serif.

  const progress = words.length > 0 ? (currentIndex / words.length) * 100 : 0;
  const timeRemaining = words.length > 0 
    ? ((words.length - currentIndex) / wpm) * 60 
    : 0;

  return (
    <TooltipProvider>
      <div className={`h-screen flex flex-col font-sans transition-colors duration-300 overflow-hidden ${theme === 'dark' ? 'bg-[#0A0A0A] text-[#E5E5E5]' : 'bg-[#F9F9F8] text-[#1A1A1A]'}`}>
        
        {/* Navigation / Top Bar */}
        {!isFocusMode && (
          <header className="fixed top-0 inset-x-0 h-24 border-b border-muted/20 z-50 flex items-center justify-between px-10">
            <div className="flex items-center space-x-6">
              <button 
                onClick={onReset}
                className="flex items-center gap-2 group transition-all"
              >
                <div className="p-2 rounded-xl group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                  <Home size={18} />
                </div>
                <h1 className="text-xl font-extrabold tracking-tighter uppercase">REEADR</h1>
              </button>
              <div className="h-4 w-[1px] bg-muted/50 hidden md:block"></div>
              {fileName && (
                <p className="hidden md:block text-[10px] font-bold text-muted-foreground uppercase tracking-widest truncate max-w-[300px]">
                  {fileName}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="text-primary"
                onClick={() => setViewMode(viewMode === 'rsvp' ? 'text' : 'rsvp')}
                disabled={!words.length}
              >
                {viewMode === 'rsvp' ? <BookOpen size={20} /> : <Monitor size={20} />}
              </Button>
              
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="text-primary">
                    <SettingsIcon size={20} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>Appearance</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <div className="p-2 space-y-4">
                    <div className="space-y-2">
                      <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Font Family</label>
                      <div className="grid grid-cols-2 gap-1">
                        {FONTS.map(f => (
                          <Button 
                            key={f.name}
                            variant={fontFamily === f.value ? 'default' : 'outline'}
                            size="sm"
                            className="text-xs h-8"
                            onClick={() => setFontFamily(f.value)}
                          >
                            {f.name}
                          </Button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Font Size: {fontSize}px</label>
                      <Slider 
                        value={[fontSize]} 
                        onValueChange={(val) => setFontSize(val[0])} 
                        min={48} 
                        max={140} 
                        step={1} 
                      />
                    </div>
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>

              <Button
                variant="ghost"
                size="icon"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              >
                {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
              </Button>
            </div>
          </header>
        )}

        <main className={`flex-1 flex flex-col ${isFocusMode ? 'pt-0 pb-0' : 'pt-24 pb-40'} overflow-hidden`}>
          {words.length === 0 ? (
            /* Home / Landing Page */
            <div ref={landingScrollRef} className="flex-1 overflow-y-auto scroll-smooth scrollbar-hide">
              <div className="max-w-6xl mx-auto px-10 pt-20 pb-10">
                <div className="flex flex-col items-center text-center max-w-3xl mx-auto min-h-[50vh] justify-center">
                  <motion.div 
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6 }}
                    className="space-y-10"
                  >
                    <div className="space-y-16">
                      <h2 className="text-7xl lg:text-[10rem] font-extrabold tracking-tighter leading-[0.8] uppercase">
                        RE<span className="relative inline-flex flex-col items-center text-primary">
                          <span>E</span>
                          <div className="absolute top-[-0.15em] w-full h-[4px] bg-primary rounded-full" />
                          <div className="absolute bottom-[-0.15em] w-full h-[4px] bg-primary rounded-full" />
                        </span>ADR
                      </h2>
                      <h3 className="text-4xl lg:text-7xl font-extrabold tracking-tighter leading-tight uppercase">
                        Read at the speed of <span className="text-primary italic">thought.</span>
                      </h3>
                      <p className="text-xl text-muted-foreground leading-relaxed font-medium max-w-xl mx-auto">
                        Reeadr combines RSVP technology with a futuristic teleprompter to eliminate eye fatigue and triple your reading efficiency.
                      </p>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
                      {[
                        { icon: <Zap size={24} />, title: "RSVP Engine", desc: "Scientific word anchoring for focus." },
                        { icon: <Monitor size={24} />, title: "Teleprompter", desc: "Continuous drift for long-form." },
                        { icon: <CheckCircle2 size={24} />, title: "Accessibility", desc: "Dyslexic-friendly themes." },
                        { icon: <EyeOff size={24} />, title: "Focus Mode", desc: "Zero distractions, just reading." }
                      ].map((feature, i) => (
                        <div key={i} className="flex flex-col items-center gap-3">
                          <div className="text-primary animate-pulse">{feature.icon}</div>
                          <div className="text-center">
                            <h4 className="font-bold text-[10px] uppercase tracking-widest text-foreground">{feature.title}</h4>
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                </div>
              </div>

              {/* The Science / Parallax RSVP Demo */}
              <RSVPSection containerRef={landingScrollRef} />

              {/* New Detail Sections */}
              <div className="max-w-6xl mx-auto px-10 py-32 space-y-40">
                <div className="grid md:grid-cols-2 gap-20 items-center">
                  <div className="space-y-6">
                    <h3 className="text-5xl font-black uppercase tracking-tighter leading-tight">The Science of Focus</h3>
                    <p className="text-lg text-muted-foreground leading-relaxed">
                      By anchoring every word at its <strong>Optimal Recognition Point (ORP)</strong>, Reeadr eliminates the need for saccades, the rapid eye movements that cause fatigue. Your brain processes information directly, rather than searching for it.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    {[1, 2, 3, 4].map(i => (
                      <div key={i} className="aspect-video bg-muted/20 rounded-2xl border border-muted/30 flex items-center justify-center p-4">
                         <div className="w-full h-1 bg-muted/30 rounded-full overflow-hidden">
                           <motion.div 
                             animate={{ x: ["-100%", "100%"] }} 
                             transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.2 }}
                             className="w-1/2 h-full bg-primary/40" 
                           />
                         </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-20 items-center">
                  <div className="order-2 md:order-1 bg-gradient-to-br from-primary/10 to-transparent p-1 shadow-2xl rounded-3xl">
                     <div className="bg-background rounded-[1.4rem] p-8 aspect-video flex flex-col justify-between">
                        <div className="h-2 w-1/3 bg-muted rounded-full" />
                        <div className="space-y-3">
                          <div className="h-4 w-full bg-muted/50 rounded-full" />
                          <div className="h-4 w-5/6 bg-muted/50 rounded-full" />
                          <div className="h-4 w-4/6 bg-muted/50 rounded-full" />
                        </div>
                        <div className="h-10 w-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground">
                          <Zap size={20} />
                        </div>
                     </div>
                  </div>
                  <div className="order-1 md:order-2 space-y-6">
                    <h3 className="text-5xl font-black uppercase tracking-tighter leading-tight">Reading Reinvented</h3>
                    <p className="text-lg text-muted-foreground leading-relaxed">
                      Whether it's a technical paper or a classic novel, Reeadr adapts. Flick between RSVP for pure velocity or the Teleprompter for an elegant, continuous drift that feels like water.
                    </p>
                  </div>
                </div>
              </div>

              {/* Upload at the Bottom */}
              <div className="max-w-6xl mx-auto px-10 pb-40">
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                >
                  <div 
                    {...getRootProps()} 
                    className={`
                      relative group h-96 rounded-[3rem] border-2 border-dashed 
                      flex flex-col items-center justify-center cursor-pointer transition-all duration-500
                      ${isDragActive ? 'border-primary bg-primary/5 scale-102' : 'border-muted hover:border-primary/50 hover:bg-muted/30'}
                    `}
                  >
                    <input {...getInputProps()} />
                    
                    <div className="absolute inset-0 rounded-[3rem] overflow-hidden pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent" />
                    </div>

                    <div className={cn(
                      "w-24 h-24 rounded-3xl flex items-center justify-center mb-8 transition-transform duration-500 group-hover:scale-110 shadow-2xl",
                      isDragActive ? "bg-primary text-primary-foreground rotate-12" : "bg-primary/10 text-primary"
                    )}>
                      <Upload size={40} strokeWidth={1.5} />
                    </div>
                    
                    <div className="text-center space-y-3 px-12 relative z-10">
                      <h3 className="text-3xl font-extrabold tracking-tight italic underline decoration-primary/20 decoration-4 underline-offset-8">
                        {isLoading ? 'Decrypting...' : (errorMsg ? 'Error' : 'Upload File')}
                      </h3>
                      <p className="text-muted-foreground font-medium uppercase tracking-widest text-xs">
                        {errorMsg || 'PDF, EPUB, or TXT.'}
                      </p>
                    </div>

                    {isLoading && (
                      <div className="mt-10 w-48">
                        <Progress value={undefined} className="h-1 bg-primary/20" />
                      </div>
                    )}
                  </div>
                </motion.div>
              </div>
            </div>
          ) : viewMode === 'rsvp' ? (
            /* RSVP Mode */
            <div 
              className="flex-1 flex flex-col items-center justify-center relative overflow-hidden cursor-pointer"
              onClick={() => setIsFocusMode(!isFocusMode)}
            >
              <div className="w-full flex justify-center">
                <ORPDisplay 
                  word={words[currentIndex]} 
                  fontSize={fontSize} 
                  fontFamily={fontFamily}
                />
              </div>

              {/* Progress and HUD */}
              {!isFocusMode && (
                <div className="absolute inset-x-0 bottom-32 flex flex-col items-center gap-8">
                  <div className="flex items-center gap-6">
                    <span className="font-mono text-xs text-muted-foreground uppercase tracking-widest">{currentIndex + 1} / {words.length}</span>
                    <span className="font-mono text-xs text-muted-foreground uppercase tracking-widest">Est. {formatTime(timeRemaining)} remaining</span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Regular Text Mode */
            <div 
              className="flex-1 overflow-hidden relative" 
              ref={readerScrollRef}
              onWheel={handleUserWheel}
              onTouchMove={handleUserTouchMove}
              onClick={() => setIsFocusMode(!isFocusMode)}
            >
              <div 
                className="max-w-4xl mx-auto w-full py-48 px-10 relative will-change-transform" 
                ref={teleContentRef}
              >
                <div className="space-y-12">
                  {!isFocusMode && (
                    <header className="space-y-4">
                      <h1 className="text-4xl font-extrabold tracking-tight underline decoration-destructive decoration-4 underline-offset-8">
                        {fileName}
                      </h1>
                      <div className="flex items-center gap-4 text-xs font-bold text-muted-foreground uppercase tracking-widest">
                        <span>{Math.round(progress)}% complete</span>
                        <div className="h-1 w-24 bg-muted/20 rounded-full overflow-hidden">
                          <div className="h-full bg-foreground" style={{ width: `${progress}%` }} />
                        </div>
                      </div>
                    </header>
                  )}

                    <div 
                      className={cn(
                        "pb-[80vh] pt-[45vh] relative",
                        theme === 'dark' ? "text-white/90" : "text-black/90",
                        isPlaying && "pointer-events-none" // Improve perf by disabling interaction during scroll
                      )}
                      style={{ 
                        fontFamily, 
                        fontSize: `${Math.max(20, fontSize / 3.2)}px`,
                        lineHeight: '2.8'
                      }}
                    >
                      {words.map((word, idx) => (
                        <React.Fragment key={idx}>
                          <span 
                            ref={idx === currentIndex ? activeWordRef : null}
                            className={cn(
                              "tele-word select-none rounded inline-block",
                              // Conditional highlighting removed as requested
                            )}
                            onClick={(e) => {
                              if (isPlaying) return;
                              e.stopPropagation();
                              setCurrentIndex(idx);
                              const offsets = wordOffsetsRef.current;
                              if (offsets[idx] !== undefined && readerScrollRef.current) {
                                scrollYRef.current = Math.max(0, offsets[idx] - (readerScrollRef.current.clientHeight / 2));
                                if (teleContentRef.current) {
                                  teleContentRef.current.style.transform = `translateY(${-scrollYRef.current}px)`;
                                }
                              }
                            }}
                          >
                            {word}
                          </span>
                          {" "}
                        </React.Fragment>
                      ))}
                    </div>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Global Controls Bar */}
        {words.length > 0 && !isFocusMode && (
          <div className="fixed bottom-0 inset-x-0 bg-background/80 backdrop-blur-xl border-t border-muted/20 px-10 py-8 z-50">
            <div className="max-w-7xl mx-auto">
              {/* Bottom Layout: 3 Column Grid for balanced spacing */}
              <div className="w-full max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 items-center gap-8 min-h-24">
                
                {/* 1. Playback Controls (Left Column) */}
                <div className="flex items-center justify-center lg:justify-start gap-6">
                  <button 
                    className="p-3 hover:bg-muted/50 rounded-full transition-colors text-muted-foreground"
                    onClick={() => setCurrentIndex(0)}
                  >
                    <RotateCcw size={22} />
                  </button>
                  <button 
                    className={`w-16 h-16 rounded-full flex items-center justify-center shadow-2xl transition-all duration-300 hover:scale-105 active:scale-95 ${theme === 'dark' ? 'bg-white text-black' : 'bg-black text-white'}`}
                    onClick={() => setIsPlaying(!isPlaying)}
                  >
                    {isPlaying ? <Pause size={32} /> : <Play size={32} className="ml-1" />}
                  </button>
                  <button 
                    className="p-3 hover:bg-muted/50 rounded-full transition-colors text-primary"
                    onClick={() => setCurrentIndex(Math.max(0, currentIndex - 10))}
                  >
                    <ChevronLeft size={22} />
                  </button>
                </div>

                {/* 2. Central Section: Progress & Speed */}
                <div className="flex flex-col items-center w-full relative z-50">
                  <div className="w-full max-w-lg flex flex-col gap-4">
                    {/* Progress */}
                    <div className="space-y-2">
                       <div className="flex justify-between text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                        <span>PROGRESS</span>
                        <span>{Math.round(progress)}% Complete, {formatTime(timeRemaining)} left</span>
                      </div>
                      <div className="relative h-1 w-full bg-muted/20 rounded-full overflow-hidden">
                        <motion.div 
                          className="absolute top-0 left-0 h-full bg-[#FF3B30]"
                          animate={{ width: `${progress}%` }}
                          transition={{ type: "spring", bounce: 0, duration: 0.1 }}
                        />
                      </div>
                    </div>

                    {/* Speed Controls */}
                    <div className="flex items-center gap-4 relative z-50 pointer-events-auto">
                      <div className="flex-1 px-1">
                        <Slider 
                          value={[wpm]} 
                          onValueChange={(val) => {
                            if (val && val[0] !== undefined) {
                              setWpm(val[0]);
                            }
                          }} 
                          min={100} 
                          max={1000} 
                          step={10}
                        />
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">WPM</label>
                        <input 
                          type="number"
                          value={wpm}
                          onChange={(e) => {
                            const val = parseInt(e.target.value);
                            setWpm(isNaN(val) ? 100 : Math.min(1000, Math.max(100, val)));
                          }}
                          className={`w-20 px-2 py-1 rounded-md text-xs font-bold text-center focus:ring-2 focus:ring-[#FF3B30] focus:outline-none transition-all ${theme === 'dark' ? 'bg-[#1A1A1A] text-white border-white/10 border' : 'bg-white text-black border-black/10 border'}`}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Right Section: Font Status */}
                <div className="hidden md:flex items-center justify-end gap-4 text-right">
                  <div>
                    <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Typeface</div>
                    <div className="text-sm font-semibold truncate max-w-[120px]">
                      {FONTS.find(f => f.value === fontFamily)?.name || 'Default'}
                    </div>
                  </div>
                  <div className="w-10 h-10 border border-muted/50 rounded-xl flex items-center justify-center">
                    <span className="font-mono font-bold text-xs">Aa</span>
                  </div>
                </div>

              </div>
            </div>
          </div>
        )}

        {/* Global CSS for custom fonts */}
        <style dangerouslySetInnerHTML={{ __html: `
          @font-face {
            font-family: 'OpenDyslexic';
            src: url('https://antijingoist.github.io/open-dyslexic/otf/OpenDyslexic-Regular.otf') format('opentype');
            font-weight: normal;
            font-style: normal;
          }
          @font-face {
            font-family: 'OpenDyslexic';
            src: url('https://antijingoist.github.io/open-dyslexic/otf/OpenDyslexic-Bold.otf') format('opentype');
            font-weight: bold;
            font-style: normal;
          }
          @font-face {
            font-family: 'OpenDyslexic';
            src: url('https://antijingoist.github.io/open-dyslexic/otf/OpenDyslexic-Italic.otf') format('opentype');
            font-weight: normal;
            font-style: italic;
          }
        `}} />
      </div>
    </TooltipProvider>
  );
}
