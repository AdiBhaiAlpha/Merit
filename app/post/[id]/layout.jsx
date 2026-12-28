// Static-export shell for the APK bundle: one placeholder param so
// `output: export` emits post/_/index.html; MainActivity serves it for
// any /post/<id> deep link and the client page reads the real id.
export function generateStaticParams() { return [{ id: '_' }]; }
export default function PostLayout({ children }) { return children; }
