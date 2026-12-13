import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { approvedTestimonials, sampleTestimonials } from './testimonials.js'
import './Testimonials.css'

const useSamples = import.meta.env.DEV && approvedTestimonials.length === 0
const reviews = useSamples ? sampleTestimonials : approvedTestimonials
const pixelsPerSecond = 28
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

function subscribeToMotion(listener) {
  reducedMotion.addEventListener('change', listener)
  return () => reducedMotion.removeEventListener('change', listener)
}

function prefersReducedMotion() {
  return reducedMotion.matches
}

function TestimonialList({ listRef, duplicate = false }) {
  return (
    <ul className="testimonials__list" role="list" ref={listRef} aria-hidden={duplicate || undefined} inert={duplicate || undefined}>
      {reviews.map(({ name, rentalType, quote, rating }) => (
        <li className="testimonial-card" key={`${name}-${quote}`}>
          <figure>
            <span className="testimonial-card__mark" aria-hidden="true">“</span>
            <blockquote><p>{quote}</p></blockquote>
            <figcaption>
              <strong>{name}</strong>
              {rentalType && <span>{rentalType}</span>}
              {rating != null && (
                <span className="testimonial-card__rating">
                  <span aria-hidden="true">★</span> {rating} out of 5
                </span>
              )}
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  )
}

function TestimonialCarousel() {
  const viewportRef = useRef(null)
  const trackRef = useRef(null)
  const sequenceRef = useRef(null)
  const animationRef = useRef(null)
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const reduceMotion = useSyncExternalStore(subscribeToMotion, prefersReducedMotion)
  const animated = reviews.length > 1 && !reduceMotion && typeof Element.prototype.animate === 'function'

  useLayoutEffect(() => {
    if (!animated) return

    const sequence = sequenceRef.current
    const animation = trackRef.current.animate([], { easing: 'linear', iterations: Infinity })
    animation.pause()
    animationRef.current = animation
    viewportRef.current.scrollLeft = 0
    let duration = 0

    function measureSequence() {
      const width = sequence.getBoundingClientRect().width
      const nextDuration = width * 1000 / pixelsPerSecond
      if (nextDuration === 0 || nextDuration === duration) return

      // Keep the same card and fraction of the gap in view when the columns resize.
      const progress = duration ? ((animation.currentTime ?? 0) % duration) / duration : 0
      animation.effect.setKeyframes([
        { transform: 'translate3d(0, 0, 0)' },
        { transform: `translate3d(-${width}px, 0, 0)` },
      ])
      animation.effect.updateTiming({ duration: nextDuration })
      animation.currentTime = progress * nextDuration
      duration = nextDuration
    }

    measureSequence()
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measureSequence) : null
    if (observer) observer.observe(sequence)
    else window.addEventListener('resize', measureSequence)

    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measureSequence)
      animation.cancel()
      animationRef.current = null
    }
  }, [animated])

  useLayoutEffect(() => {
    const animation = animationRef.current
    if (!animated || !animation) return

    if (paused || hovered) animation.pause()
    else animation.play()
  }, [animated, paused, hovered])

  return (
    <section className="testimonials section-wrap" aria-labelledby="testimonials-heading">
      <header className="testimonials__header">
        <h2 id="testimonials-heading" className="home-section-heading">What our customers say</h2>
        {useSamples && <p>Sample testimonials</p>}
        {animated && (
          <button
            className="button button--outline"
            type="button"
            aria-label={`${paused ? 'Play' : 'Pause'} testimonials`}
            aria-controls="testimonials-track"
            onClick={() => setPaused((previous) => !previous)}
          >
            {paused ? 'Play' : 'Pause'}
          </button>
        )}
      </header>

      <div
        className="testimonials__viewport"
        ref={viewportRef}
        data-animated={animated}
        style={{ '--testimonial-count': reviews.length }}
        role={animated ? undefined : 'group'}
        aria-label={animated ? undefined : 'Scrollable customer testimonials'}
        tabIndex={animated || reviews.length === 1 ? undefined : 0}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'touch') setHovered(true)
        }}
        onPointerLeave={() => setHovered(false)}
      >
        <div id="testimonials-track" className="testimonials__track" ref={trackRef}>
          <TestimonialList listRef={sequenceRef} />
          {animated && <TestimonialList duplicate />}
        </div>
      </div>
    </section>
  )
}

export default function Testimonials() {
  return reviews.length > 0 ? <TestimonialCarousel /> : null
}
