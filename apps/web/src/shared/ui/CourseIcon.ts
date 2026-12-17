// A course's icon: the catalog names each course with an emoji (Anki keeps it in the deck's name); the site draws the
// lucide icon that means the same, so that every course has the same stroke on every system.
import {
  Accessibility,
  Ambulance,
  Baby,
  Bird,
  BookOpen,
  Bone,
  Brain,
  Bug,
  Building2,
  ChartColumn,
  ChartLine,
  ClipboardList,
  Dna,
  Droplets,
  Ear,
  Earth,
  Eye,
  Files,
  FlaskConical,
  Handshake,
  HeartPulse,
  Hospital,
  House,
  Landmark,
  type LucideIcon,
  Magnet,
  Microscope,
  PersonStanding,
  Pill,
  Puzzle,
  Ruler,
  Salad,
  ScanLine,
  Scale,
  Search,
  Shield,
  Slice,
  Stethoscope,
  Syringe,
  Target,
  TestTube,
  TestTubes,
  ToyBrick,
  Users,
  Wheat,
  Wind,
} from 'lucide-react';
import { createElement } from 'react';

type Hue = keyof typeof TONES;

/** Each course keeps the color its emoji had: the icon's stroke, and the soft square behind it on cards. */
const TONES = {
  red: ['text-red-600 dark:text-red-300', 'bg-red-100 dark:bg-red-500/15'],
  orange: ['text-orange-600 dark:text-orange-300', 'bg-orange-100 dark:bg-orange-500/15'],
  amber: ['text-amber-700 dark:text-amber-300', 'bg-amber-100 dark:bg-amber-500/15'],
  lime: ['text-lime-700 dark:text-lime-300', 'bg-lime-100 dark:bg-lime-500/15'],
  emerald: ['text-emerald-700 dark:text-emerald-300', 'bg-emerald-100 dark:bg-emerald-500/15'],
  sky: ['text-sky-700 dark:text-sky-300', 'bg-sky-100 dark:bg-sky-500/15'],
  blue: ['text-blue-600 dark:text-blue-300', 'bg-blue-100 dark:bg-blue-500/15'],
  violet: ['text-violet-600 dark:text-violet-300', 'bg-violet-100 dark:bg-violet-500/15'],
  pink: ['text-pink-600 dark:text-pink-300', 'bg-pink-100 dark:bg-pink-500/15'],
  rose: ['text-rose-600 dark:text-rose-300', 'bg-rose-100 dark:bg-rose-500/15'],
  slate: ['text-slate-600 dark:text-slate-300', 'bg-slate-200 dark:bg-slate-500/20'],
} as const;

const ICONS: Record<string, readonly [LucideIcon, Hue]> = {
  '🎯': [Target, 'red'],
  '🩺': [Stethoscope, 'sky'],
  '⚖': [Scale, 'amber'],
  '🧠': [Brain, 'pink'],
  '🦴': [Bone, 'amber'],
  '📊': [ChartColumn, 'blue'],
  '🏥': [Hospital, 'red'],
  '🧬': [Dna, 'violet'],
  '🔬': [Microscope, 'sky'],
  '💊': [Pill, 'orange'],
  '🦠': [Bug, 'lime'],
  '🧫': [TestTubes, 'emerald'],
  '👂': [Ear, 'orange'],
  '👥': [Users, 'blue'],
  '🧩': [Puzzle, 'emerald'],
  '🔪': [Slice, 'slate'],
  '🩻': [ScanLine, 'slate'],
  '👶': [Baby, 'amber'],
  '🚑': [Ambulance, 'red'],
  '🤰': [PersonStanding, 'pink'],
  '⚗': [FlaskConical, 'violet'],
  '📐': [Ruler, 'amber'],
  '🤝': [Handshake, 'amber'],
  '🧲': [Magnet, 'red'],
  '🌎': [Earth, 'emerald'],
  '🧪': [TestTube, 'emerald'],
  '❤': [HeartPulse, 'rose'],
  '📈': [ChartLine, 'emerald'],
  '🔎': [Search, 'blue'],
  '🥗': [Salad, 'lime'],
  '🫁': [Wind, 'rose'],
  '🛡': [Shield, 'blue'],
  '📉': [ChartLine, 'red'],
  '🏛': [Landmark, 'amber'],
  '📋': [ClipboardList, 'amber'],
  '👵': [PersonStanding, 'slate'],
  '📑': [Files, 'blue'],
  '🦽': [Accessibility, 'blue'],
  '🕊': [Bird, 'sky'],
  '🏠': [House, 'orange'],
  '🧸': [ToyBrick, 'amber'],
  '💉': [Syringe, 'sky'],
  '👁': [Eye, 'sky'],
  '🧴': [Droplets, 'sky'],
  '🏙': [Building2, 'slate'],
  '🌾': [Wheat, 'amber'],
};

function courseIcon(emoji: string | undefined): readonly [LucideIcon, Hue] {
  return (
    (emoji === undefined ? undefined : ICONS[emoji.replace(/\uFE0F/g, '')]) ?? [BookOpen, 'slate']
  );
}

/** The soft colored square a card puts behind a course's icon. */
export function courseChip(emoji: string | undefined): string {
  const [stroke, fill] = TONES[courseIcon(emoji)[1]];
  return `${stroke} ${fill}`;
}

export function CourseIcon({
  emoji,
  className = 'size-4',
}: {
  emoji: string | undefined;
  className?: string;
}) {
  const [icon, hue] = courseIcon(emoji);
  return createElement(icon, {
    className: `flex-none ${TONES[hue][0]} ${className}`,
    strokeWidth: 1.75,
    'aria-hidden': true,
  });
}
