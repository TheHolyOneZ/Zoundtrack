export function Head({ children, first }: { children: string; first?: boolean }) {
  const at = children.lastIndexOf(" ");
  return (
    <h2 className={first ? "head head-first" : "head"}>
      {at > 0 ? (
        <>
          {children.slice(0, at + 1)}
          <em>{children.slice(at + 1)}</em>
        </>
      ) : (
        children
      )}
    </h2>
  );
}
