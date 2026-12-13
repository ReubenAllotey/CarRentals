import { useEffect, useState, useSyncExternalStore } from 'react'

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

function subscribeToMotion(listener) {
  reducedMotion.addEventListener('change', listener)
  return () => reducedMotion.removeEventListener('change', listener)
}

function getMotionPreference() {
  return reducedMotion.matches
}

function changeSlide(slide, index, count) {
  const active = (index + count) % count
  return active === slide.active ? slide : { active, outgoing: slide.active }
}

const serviceFeatures = ['Self-drive', 'With a driver', 'Guest booking']

function Hero({ vehicles }) {
  const [slide, setSlide] = useState({ active: 0, outgoing: null })
  const activeIndex = slide.active
  const [playback, setPlayback] = useState(null)
  const prefersReducedMotion = useSyncExternalStore(subscribeToMotion, getMotionPreference)
  const count = vehicles.length
  const isPlaying = count > 1 && (playback?.reducedMotion === prefersReducedMotion
    ? playback.playing
    : !prefersReducedMotion)

  useEffect(() => {
    if (!isPlaying) return

    const timer = window.setTimeout(() => {
      setSlide((current) => changeSlide(current, current.active + 1, count))
    }, 5000)

    return () => window.clearTimeout(timer)
  }, [activeIndex, count, isPlaying])

  function moveSlide(direction) {
    setSlide((current) => changeSlide(current, current.active + direction, count))
  }

  return (
    <section id="home" className="hero" aria-labelledby="hero-heading" data-playing={isPlaying} data-has-vehicles={count > 0} tabIndex={-1}>
      <div className="section-wrap hero__inner">
        <div className="hero__copy">
          <p className="hero__eyebrow">Car rental in Ghana</p>
          <h1 id="hero-heading">Your trip. <span>Your way.</span></h1>
          <p className="hero__subtitle">Rent a car for self-drive or book with a driver.</p>
          <div className="hero__actions">
            <a className="button button--amber" href="#fleet">Browse Our Fleet</a>
            <a className="button button--hero-outline" href="#how-it-works">How It Works</a>
          </div>
          <ul className="hero__features" role="list">
            {serviceFeatures.map((feature) => <li key={feature}>{feature}</li>)}
          </ul>
        </div>
      </div>

      <div className="hero__showcase">
        <div className="hero__media" aria-hidden="true">
          {vehicles.map((vehicle, index) => (
            <div
              className={`hero__slide${index === activeIndex ? ' is-active' : ''}${index === slide.outgoing ? ' is-outgoing' : ''}`}
              key={vehicle.id}
            >
              <img
                src={vehicle.image}
                alt=""
                style={{ '--desktop-crop': vehicle.heroPosition, '--mobile-crop': vehicle.mobileHeroPosition }}
                fetchPriority={index === 0 ? 'high' : 'low'}
              />
            </div>
          ))}
        </div>

        <div className="section-wrap hero__controls">
          <a className="hero__down" href="#trip" aria-label="Scroll to Plan your trip">
            <span className="chevron chevron--down" aria-hidden="true" />
          </a>
          {count > 0 && <div className="carousel" role="group" aria-label="Vehicle slideshow controls">
            <p className="carousel__name" aria-live={isPlaying ? 'off' : 'polite'} aria-atomic="true">
              {vehicles[activeIndex].name} · {vehicles[activeIndex].category}
            </p>
            {count > 1 && <div className="carousel__buttons">
              <button className="carousel__button" type="button" aria-label="Previous slide" onClick={() => moveSlide(-1)}>
                <span className="chevron chevron--back" aria-hidden="true" />
              </button>
              <div className="carousel__dots">
                {vehicles.map((vehicle, index) => (
                  <button
                    className="carousel__dot"
                    type="button"
                    key={vehicle.id}
                    aria-label={`Show ${vehicle.name}`}
                    aria-current={index === activeIndex ? 'true' : undefined}
                    onClick={() => setSlide((current) => changeSlide(current, index, count))}
                  />
                ))}
              </div>
              <button className="carousel__button" type="button" aria-label="Next slide" onClick={() => moveSlide(1)}>
                <span className="chevron chevron--next" aria-hidden="true" />
              </button>
              <button
                className="carousel__button carousel__playback"
                type="button"
                aria-label={isPlaying ? 'Pause slideshow' : 'Play slideshow'}
                onClick={() => setPlayback({ reducedMotion: prefersReducedMotion, playing: !isPlaying })}
              >
                <span className={isPlaying ? 'pause-icon' : 'play-icon'} aria-hidden="true" />
              </button>
            </div>}
          </div>}
        </div>
      </div>
    </section>
  )
}

export default Hero
