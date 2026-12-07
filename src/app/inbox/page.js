import { redirect } from 'next/navigation';

// The inbox opens as a popup from the Week page.
export default function Moved() {
  redirect('/?inbox=1');
}
