const folders = [
  {
    icon: '🌍',
    name: 'mothership/',
    desc: 'The front door. The sun. Everything orbits here.',
    status: 'online',
    statusColor: 'bg-green-400',
  },
  {
    icon: '🩹',
    name: 'duct-tape/',
    desc: 'Shared code holding everything together (barely).',
    status: 'stable-ish',
    statusColor: 'bg-yellow-400',
  },
  {
    icon: '⛵',
    name: 'ships/',
    desc: 'Projects that survived localhost. They might even work.',
    status: 'deployed',
    statusColor: 'bg-green-400',
  },
  {
    icon: '🧪',
    name: 'lab-rats/',
    desc: 'Wild ideas and code that said "hold my beer".',
    status: 'volatile',
    statusColor: 'bg-red-400',
  },
]

export default function RepoMap() {
  return (
    <section id="projects" className="py-24 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Section Header */}
        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-bold mb-4">
            Repo Map
          </h2>
          <p className="text-gray-500 text-lg font-mono">
            {'// '}the architecture behind the madness
          </p>
        </div>

        {/* Folder Grid */}
        <div className="grid md:grid-cols-2 gap-6">
          {folders.map((folder) => (
            <div
              key={folder.name}
              className="glass-card rounded-2xl p-6 hover:border-white/20 transition-all duration-300 hover:scale-[1.02] group"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{folder.icon}</span>
                  <code className="text-lg text-white font-semibold">
                    {folder.name}
                  </code>
                </div>
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${folder.statusColor} animate-pulse`} />
                  <span className="text-xs text-gray-500 font-mono">
                    {folder.status}
                  </span>
                </div>
              </div>
              <p className="text-gray-400 ml-11">{folder.desc}</p>
            </div>
          ))}
        </div>

        {/* Fun commit-style message */}
        <div className="mt-12 text-center">
          <div className="command-badge inline-block rounded-xl px-6 py-3 font-mono text-sm">
            <span className="text-yellow-400">$</span>{' '}
            <span className="text-gray-400">git log --oneline -1</span>
            <br />
            <span className="text-tech-cyan">a3f82d1</span>{' '}
            <span className="text-gray-500">feat: add yet another project instead of finishing the last twelve</span>
          </div>
        </div>
      </div>
    </section>
  )
}
