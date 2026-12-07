import { redirect } from 'next/navigation';

// The week board is the home page now.
export default function WeekRedirect() {
  redirect('/');
}
