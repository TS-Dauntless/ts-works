import { useState, useEffect } from 'react'

const phrases = [
  'mass-producing websites nobody asked for',
  'deploying side quests into production',
  'turning caffeine into subdomains',
  'building tools for problems I invented',
  'shipping code at 2 AM (no regrets)',
  'automating things that take 5 minutes manually',
]

export default function Hero() {
  const [phraseIndex, setPhraseIndex] = useState(0)
  const [displayed, setDisplayed] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    const current = phrases[phraseIndex]
    let timeout

    if (!isDeleting && displayed.length < current.length) {
      timeout = setTimeout(() => {
        setDisplayed(current.slice(0, displayed.length + 1))
      }, 45)
    } else if (!isDeleting && displayed.length === current.length) {
      timeout = setTimeout(() => setIsDeleting(true), 2000)
    } else if (isDeleting && displayed.length > 0) {
      timeout = setTimeout(() => {
        setDisplayed(current.slice(0, displayed.length - 1))
      }, 25)
    } else if (isDeleting && displayed.length === 0) {
      setIsDeleting(false)
      setPhraseIndex((prev) => (prev + 1) % phrases.length)
    }

    return () => clearTimeout(timeout)
  }, [displayed, isDeleting, phraseIndex])

  return (
    <section className="min-h-screen flex items-center justify-center relative overflow-hidden px-4">
      {/* Animated background orbs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-tech-blue rounded-full mix-blend-screen blur-[100px] opacity-15 animate-float" />
        <div
          className="absolute top-40 right-20 w-96 h-96 bg-tech-purple rounded-full mix-blend-screen blur-[100px] opacity-15 animate-float"
          style={{ animationDelay: '1s' }}
        />
        <div
          className="absolute bottom-20 left-1/2 w-80 h-80 bg-tech-cyan rounded-full mix-blend-screen blur-[100px] opacity-15 animate-float"
          style={{ animationDelay: '2s' }}
        />
      </div>

      <div className="max-w-5xl mx-auto text-center relative z-10">
        {/* Status Badge */}
        <div className="mb-8 inline-block">
          <div className="command-badge rounded-full px-6 py-3 inline-flex items-center gap-3">
            <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
            <span className="text-sm font-mono">
              <span className="text-gray-400">tsworks</span>
              <span className="text-gray-500">.</span>
              <span className="text-gray-300">in</span>
            </span>
            <span className="text-gray-600 text-xs">|</span>
            <span className="text-gray-500 text-xs">systems nominal</span>
          </div>
        </div>

        {/* Main Heading */}
        <h1 className="text-6xl md:text-8xl font-extrabold mb-6 bg-gradient-to-r from-white via-indigo-200 to-cyan-200 bg-clip-text text-transparent leading-tight">
          TS Works
        </h1>

        {/* Typing subtitle */}
        <div className="h-16 flex items-center justify-center mb-8">
          <p className="text-xl md:text-2xl text-gray-400 font-mono">
            <span className="text-gray-600">{'> '}</span>
            {displayed}
            <span className="text-tech-cyan animate-blink">▊</span>
          </p>
        </div>

        {/* Tagline */}
        <p className="text-lg text-gray-500 max-w-2xl mx-auto mb-12">
          A digital lab for building tools, experiments, and ideas.
          <br />
          <span className="text-gray-600 text-sm italic">
            (One developer's elaborate excuse to mass-produce websites nobody asked for.)
          </span>
        </p>

        {/* CTA */}
        <div className="flex flex-col items-center gap-6">
          <a
            href="#projects"
            className="command-badge inline-block px-10 py-4 rounded-full text-lg font-semibold hover:shadow-[0_0_40px_rgba(255,255,255,0.2)] transition-all duration-300 hover:scale-105"
          >
            <span className="text-gray-300">Enter</span>{' '}
            <span className="text-gray-500">the</span>{' '}
            <span className="text-gray-300">Lab</span>{' '}
            <span className="text-gray-600 text-sm ml-2">⌘↵</span>
          </a>

          {/* Scroll hint */}
          <div className="animate-bounce mt-4">
            <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
            </svg>
          </div>
        </div>
      </div>
    </section>
  )
}
