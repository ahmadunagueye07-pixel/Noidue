import { redirect } from 'next/navigation';

/** An address that does not exist, or no longer does. */
export default function Elsewhere() {
  redirect('/admin');
}
