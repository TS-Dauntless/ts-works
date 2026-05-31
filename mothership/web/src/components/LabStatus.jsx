import { useState } from 'react'

const techStack = [
  { name: 'Node.js', icon: '🟢', note: 'runtime of choice' },
  { name: 'React', icon: '⚛️', note: 'because JSX is just HTML with opinions' },
  { name: 'Tailwind CSS', icon: '🎨', note: 'utility-first, regrets-last' },
  { name: 'PostgreSQL', icon: '🐘', note: 'where the data actually lives' },
  { name: 'Express', icon: '🚂', note: 'the server framework that refuses to retire' },
  { name: 'Vite', icon: '⚡', note: 'fast builds, faster vibes' },
]

const stats = [
  { label: 'Subdomains planned', value: '∞', subtext: 'and counting' },
  { label: 'Side projects finished', value: '3', subtext: '(out of 47 started)' },
  { label: 'Coffee consumed', value: '☕×10³', subtext: 'approximately' },
  { label: 'Sleep lost', value: 'yes', subtext: 'hours, days, concepts of time' },
]

export default function LabStatus() {
  const [hoveredTech, setHoveredTech] = useState(null)

  return (
    <section className="py-24 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Section Header */}
        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-bold mb-4">
            Lab Status
          </h2>
          <p className="text-gray-500 text-lg">
            Current vital signs of this operation
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-16">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="glass-card rounded-2xl p-6 text-center"
            >
              <div className="text-3xl md:text-4xl font-bold text-white mb-1">
                {stat.value}
              </div>
              <div className="text-sm text-gray-400 mb-1">{stat.label}</div>
              <div className="text-xs text-gray-600 italic">{stat.subtext}</div>
            </div>
          ))}
        </div>

        {/* Tech Stack */}
        <div className="command-badge rounded-2xl p-8">
          <h3 className="text-xl font-semibold mb-6 text-gray-300">
            <span className="text-gray-600">{'// '}</span>
            Tech stack (a.k.a. "things that haven't broken... yet")
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {techStack.map((tech) => (
              <div
                key={tech.name}
                className="relative flex items-center gap-3 px-4 py-3 rounded-xl bg-white/[0.02] border border-white/5 hover:border-tech-cyan/30 transition-all cursor-default"
                onMouseEnter={() => setHoveredTech(tech.name)}
                onMouseLeave={() => setHoveredTech(null)}
              >
                <span className="text-xl">{tech.icon}</span>
                <div>
                  <span className="text-sm text-white font-medium">{tech.name}</span>
                  {hoveredTech === tech.name && (
                    <p className="text-xs text-gray-500 mt-0.5">{tech.note}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
