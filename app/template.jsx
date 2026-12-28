export default function Template({ children }) {
  // Re-mounts on every navigation -> smooth page transition animation.
  return <div className="page-anim">{children}</div>;
}
