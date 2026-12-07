import {
  FolderKanban,
  TrendingUp,
  Users,
  Award,
  Paperclip,
  PenLine,
  Lightbulb,
  UserCheck,
  Target,
  Star,
  CircleAlert,
  FileText,
  RefreshCw,
  ShieldAlert,
  Inbox,
  Trophy,
  CheckCircle2,
  XCircle,
  Ban,
  ListPlus,
} from 'lucide-react';

/**
 * One icon per idea, used everywhere that idea appears (task popup, cards,
 * Stats, popups), so the same thing always looks the same.
 */
export const ICONS = {
  // Task popup sections, card nudges and card counts
  project: FolderKanban,
  impact: TrendingUp,
  people: Users,
  tags: Award,
  links: Paperclip,
  story: PenLine,
  lessons: Lightbulb,
  // Stats
  created: ListPlus,
  win: Trophy,
  complete: CheckCircle2,
  lose: XCircle,
  cancelled: Ban,
  supporters: UserCheck,
  dimensions: Target,
  lps: Star,
  attention: CircleAlert,
  promo: FileText,
  remeasure: RefreshCw,
  scope: ShieldAlert,
  inbox: Inbox,
};

/** An icon sized and aligned to sit inline with text. */
export function Icon({ name, size = 13, style, ...rest }) {
  const C = ICONS[name];
  if (!C) return null;
  return <C size={size} aria-hidden="true" style={{ verticalAlign: '-2px', flexShrink: 0, ...style }} {...rest} />;
}
