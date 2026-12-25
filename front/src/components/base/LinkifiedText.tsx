const LINK = /(https?:\/\/[^\s<>"']+)/g;

/** Plain text whose http(s) addresses are clickable. */
export default function LinkifiedText({ text }: { text: string }) {
  return text.split(LINK).map((part, index) => (
    index % 2 === 1
      ? <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="break-all font-medium underline underline-offset-2">{part}</a>
      : part
  ));
}
