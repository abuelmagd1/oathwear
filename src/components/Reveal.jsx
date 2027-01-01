import { useReveal } from '../hooks/useReveal'

export default function Reveal({ as: Tag = 'div', variant = '', delay = 0, className = '', style, children, ...rest }) {
  const [ref, inView] = useReveal()
  const cls = ['reveal' + (variant ? `-${variant}` : ''), inView ? 'in' : '', className].filter(Boolean).join(' ')
  // `style` is destructured out explicitly and merged (not spread) so a
  // caller-supplied style never silently clobbers the stagger delay —
  // that ordering bug was killing the delay wherever both were passed.
  const mergedStyle = { transitionDelay: delay ? `${delay}s` : undefined, ...style }
  return (
    <Tag ref={ref} className={cls} style={mergedStyle} {...rest}>
      {children}
    </Tag>
  )
}
