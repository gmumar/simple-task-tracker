import { redirect } from 'next/navigation';

// The promo doc opens from “Write promo doc” on Stats.
export default function Moved() {
  redirect('/stats');
}
