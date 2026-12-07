import { redirect } from 'next/navigation';

// Coverage opens from the L6 cards on Stats.
export default function Moved() {
  redirect('/stats');
}
