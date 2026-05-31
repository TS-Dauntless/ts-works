export default function Philosophy() {
  return (
    <section className="py-24 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="glass-card rounded-3xl p-8 md:p-12 border-l-4 border-tech-cyan">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-gradient-to-br from-tech-cyan/20 to-tech-blue/20 rounded-xl flex items-center justify-center shrink-0 text-2xl">
              🌐
            </div>
            <div>
              <h2 className="text-2xl md:text-3xl font-bold mb-4 text-white">
                Subdomain Philosophy
              </h2>
              <p className="text-lg text-gray-300 leading-relaxed mb-4">
                Each project gets its own subdomain. Like apartments in a building—
                they share an address but have completely different vibes inside.
              </p>
              <div className="font-mono text-sm space-y-2 mb-6">
                <div className="flex items-center gap-2">
                  <span className="text-tech-cyan">→</span>
                  <code className="text-gray-400">
                    project<span className="text-tech-cyan">.tsworks.in</span>
                  </code>
                  <span className="text-gray-600">// isolated, independent</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-tech-purple">→</span>
                  <code className="text-gray-400">
                    experiment<span className="text-tech-purple">.tsworks.in</span>
                  </code>
                  <span className="text-gray-600">// might explode</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-tech-green">→</span>
                  <code className="text-gray-400">
                    api<span className="text-tech-green">.tsworks.in</span>
                  </code>
                  <span className="text-gray-600">// the backbone</span>
                </div>
              </div>
              <p className="text-gray-500 text-sm">
                No monolithic apps. No complex routing. Just clean, focused tools
                that do one thing well—like Unix philosophy, but with more CSS gradients.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
