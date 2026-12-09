import { redirect } from 'next/navigation';

export default function LanguageShortcutPage({ params }) {
  const id = encodeURIComponent(decodeURIComponent(params?.id || 'hindi'));
  redirect(`/musics/language/${id}`);
}
