import Hero from './components/Hero'
import RepoMap from './components/RepoMap'
import LabStatus from './components/LabStatus'
import Philosophy from './components/Philosophy'
import Footer from './components/Footer'

export default function App() {
  return (
    <div className="gradient-bg min-h-screen">
      <Hero />
      <RepoMap />
      <LabStatus />
      <Philosophy />
      <Footer />
    </div>
  )
}
