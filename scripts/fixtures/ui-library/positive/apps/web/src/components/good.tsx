import Link from "next/link";

export function Good() {
  return (
    <form action="/save">
      <nav aria-label="Contoh">
        <Link href="/dashboard">Dasbor</Link>
      </nav>
      <input type="hidden" name="next" value="/dashboard" />
    </form>
  );
}
