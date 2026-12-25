// All images used by these shared components are local files or user-selected blobs.
export default function Image({ priority, unoptimized, ...props }) {
  return <img {...props} fetchPriority={priority ? 'high' : undefined} />
}
