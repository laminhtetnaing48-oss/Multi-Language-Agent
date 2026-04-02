import { 
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  addDoc, 
  serverTimestamp,
  doc,
  getDoc,
  getDocFromServer
} from "firebase/firestore";
import { db, auth } from "../firebase";
import { useAuthState } from "react-firebase-hooks/auth";
import { motion } from "motion/react";
import { 
  ArrowRight, 
  Check, 
  ChevronRight, 
  Globe, 
  Layers, 
  Zap, 
  Star,
  Menu,
  X,
  Loader2,
  AlertCircle
} from "lucide-react";
import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import VoiceAgent from "../components/VoiceAgent";

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: any, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  // We don't throw here to avoid crashing the whole app, but we could set an error state
  return errInfo;
}

export default function Landing() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [projects, setProjects] = useState<any[]>([]);
  const [packages, setPackages] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [contactStatus, setContactStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  useEffect(() => {
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error: any) {
        if(error instanceof Error && error.message.includes('the client is offline')) {
          setFirestoreError("Could not connect to Firestore. Please check your configuration.");
        }
      }
    }
    testConnection();

    const qProjects = query(collection(db, "projects"), orderBy("order", "asc"));
    const unsubProjects = onSnapshot(qProjects, (snapshot) => {
      setProjects(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "projects");
    });

    const qPackages = query(collection(db, "packages"), orderBy("order", "asc"));
    const unsubPackages = onSnapshot(qPackages, (snapshot) => {
      setPackages(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "packages");
    });

    const unsubSettings = onSnapshot(doc(db, "settings", "global"), (doc) => {
      if (doc.exists()) {
        setSettings(doc.data());
      }
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, "settings/global");
      setLoading(false);
    });

    return () => {
      unsubProjects();
      unsubPackages();
      unsubSettings();
    };
  }, []);

  const handleContactSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setContactStatus('sending');
    const formData = new FormData(e.currentTarget);
    try {
      await addDoc(collection(db, "contacts"), {
        name: formData.get('name'),
        email: formData.get('email'),
        message: formData.get('message'),
        createdAt: serverTimestamp()
      });
      setContactStatus('success');
      (e.target as HTMLFormElement).reset();
      setTimeout(() => setContactStatus('idle'), 5000);
    } catch (error: any) {
      handleFirestoreError(error, OperationType.WRITE, "contacts");
      setContactStatus('error');
    }
  };

  const heroVideo = settings?.heroVideoUrl || "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260315_073750_51473149-4350-4920-ae24-c8214286f323.mp4";

  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans selection:bg-white selection:text-black">
      {firestoreError && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[100] w-full max-w-md px-6">
          <div className="bg-red-500/10 border border-red-500/50 backdrop-blur-xl p-4 rounded-2xl flex items-center gap-4 text-red-500">
            <AlertCircle className="w-6 h-6 shrink-0" />
            <div className="text-sm font-medium">{firestoreError}</div>
            <button onClick={() => setFirestoreError(null)} className="ml-auto opacity-50 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      {loading ? (
        <div className="h-screen bg-black flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-white animate-spin" />
        </div>
      ) : (
        <>
          {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between liquid-glass-strong rounded-full px-6 py-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center">
              <Globe className="w-5 h-5 text-black" />
            </div>
            <span className="font-bold text-xl tracking-tighter">ORBIT</span>
          </div>
          
          <div className="hidden md:flex items-center gap-8 text-sm font-medium opacity-70">
            <a href="#services" className="hover:opacity-100 transition-opacity">Services</a>
            <a href="#process" className="hover:opacity-100 transition-opacity">Process</a>
            <a href="#pricing" className="hover:opacity-100 transition-opacity">Pricing</a>
            <a href="#projects" className="hover:opacity-100 transition-opacity">Projects</a>
          </div>

          <div className="flex items-center gap-4">
            <button 
              onClick={() => document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' })}
              className="hidden md:block px-5 py-2 bg-white text-black rounded-full text-sm font-bold hover:scale-105 transition-transform"
            >
              Join our orbit
            </button>
            <button 
              className="md:hidden p-2"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
            >
              {isMenuOpen ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Menu */}
      {isMenuOpen && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="fixed inset-0 z-40 bg-black/95 flex flex-col items-center justify-center gap-8 text-2xl font-bold"
        >
          <a href="#services" onClick={() => setIsMenuOpen(false)}>Services</a>
          <a href="#process" onClick={() => setIsMenuOpen(false)}>Process</a>
          <a href="#pricing" onClick={() => setIsMenuOpen(false)}>Pricing</a>
          <a href="#projects" onClick={() => setIsMenuOpen(false)}>Projects</a>
          <button 
            onClick={() => {
              setIsMenuOpen(false);
              document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="px-8 py-3 bg-white text-black rounded-full"
          >
            Join our orbit
          </button>
        </motion.div>
      )}

      {/* Hero Section */}
      <section className="relative h-screen flex flex-col items-center justify-center px-6 overflow-hidden">
        <div className="absolute inset-0 z-0">
          <video
            key={heroVideo}
            autoPlay
            loop
            muted
            playsInline
            className="w-full h-full object-cover opacity-30"
          >
            <source src={heroVideo} type="video/mp4" />
          </video>
          <div className="absolute inset-0 bg-gradient-to-b from-[#050505] via-transparent to-[#050505] opacity-80" />
        </div>

        <div className="relative z-10 max-w-4xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <span className="inline-block px-4 py-1.5 mb-6 text-xs font-bold tracking-widest uppercase border border-white/20 rounded-full">
              {settings?.heroBadge || "Orbit Web Agency"}
            </span>
            <h1 className="text-6xl md:text-8xl font-bold tracking-tighter leading-[0.9] mb-8 whitespace-pre-line">
              {settings?.heroTitle || "Engineering the architecture of perception"}
            </h1>
            <p className="text-lg md:text-xl opacity-60 mb-10 max-w-2xl mx-auto">
              {settings?.heroDescription || "\"We design environments that influence behavior.\" Partner with a team of expert psychologists and engineers shaping the future of digital interaction."}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <button 
                onClick={() => document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' })}
                className="w-full sm:w-auto px-8 py-4 bg-white text-black rounded-full font-bold flex items-center justify-center gap-2 hover:scale-105 transition-transform"
              >
                Start a Project <ArrowRight className="w-4 h-4" />
              </button>
              <button 
                onClick={() => document.getElementById('projects')?.scrollIntoView({ behavior: 'smooth' })}
                className="w-full sm:w-auto px-8 py-4 liquid-glass rounded-full font-bold border border-white/10 hover:bg-white/5 transition-colors"
              >
                View Our Work
              </button>
            </div>
          </motion.div>
        </div>

        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1, duration: 1 }}
          className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 opacity-30"
        >
          <span className="text-[10px] uppercase tracking-[0.3em]">Scroll</span>
          <div className="w-[1px] h-12 bg-gradient-to-b from-white to-transparent" />
        </motion.div>
      </section>

      {/* Features / Process */}
      <section id="process" className="py-32 px-6 bg-white text-black">
        <div className="max-w-7xl mx-auto">
          <div className="grid md:grid-cols-2 gap-20 items-center mb-32">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest opacity-40 mb-4 block">The Behavioral Standard</span>
              <h2 className="text-5xl md:text-6xl font-bold tracking-tighter leading-tight mb-8">
                {settings?.processTitle || "Meticulous observation of human interaction."}
              </h2>
              <p className="text-xl opacity-60 mb-8">
                Discover the meticulous process behind our behavioral environments. Every pixel is a stimulus, every line of code is a variable in the user's experience.
              </p>
              <div className="space-y-4">
                {["Subtle behavioral cues", "Psychologically optimized structure", "Cognitive-focused UX"].map((item, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="w-5 h-5 rounded-full bg-black flex items-center justify-center">
                      <Check className="w-3 h-3 text-white" />
                    </div>
                    <span className="font-medium">{item}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="relative aspect-square bg-neutral-100 rounded-3xl overflow-hidden group">
              <img 
                src="https://picsum.photos/seed/agency/1000/1000" 
                alt="Process" 
                className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-700"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>

          <div id="services" className="grid md:grid-cols-3 gap-8">
            <div className="p-10 rounded-3xl border border-neutral-200 hover:border-black transition-colors">
              <div className="w-12 h-12 bg-neutral-100 rounded-2xl flex items-center justify-center mb-6">
                <Zap className="w-6 h-6" />
              </div>
              <h3 className="text-2xl font-bold mb-4 tracking-tight">Behavioral Architecture</h3>
              <p className="opacity-60 leading-relaxed">Environments engineered to align with human intuition and cognitive patterns.</p>
            </div>
            <div className="p-10 rounded-3xl border border-neutral-200 hover:border-black transition-colors">
              <div className="w-12 h-12 bg-neutral-100 rounded-2xl flex items-center justify-center mb-6">
                <Star className="w-6 h-6" />
              </div>
              <h3 className="text-2xl font-bold mb-4 tracking-tight">The Cognitive Standard</h3>
              <p className="opacity-60 leading-relaxed">Meticulous observation where every pixel is a stimulus and every interaction is a data point.</p>
            </div>
            <div className="p-10 rounded-3xl border border-neutral-200 hover:border-black transition-colors">
              <div className="w-12 h-12 bg-neutral-100 rounded-2xl flex items-center justify-center mb-6">
                <Layers className="w-6 h-6" />
              </div>
              <h3 className="text-2xl font-bold mb-4 tracking-tight">Neural Scaling</h3>
              <p className="opacity-60 leading-relaxed">Robust systems designed to scale alongside the complexity of human interaction.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Projects */}
      <section id="projects" className="py-32 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-20 gap-8">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest opacity-40 mb-4 block">Portfolio</span>
              <h2 className="text-5xl md:text-7xl font-bold tracking-tighter">
                {settings?.projectsTitle || "Featured Projects"}
              </h2>
            </div>
            <button className="flex items-center gap-2 font-bold text-lg hover:gap-4 transition-all">
              View all work <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {projects.length > 0 ? projects.map((project, i) => (
              <motion.div 
                key={project.id}
                whileHover={{ y: -10 }}
                className="group cursor-pointer"
              >
                <div className="relative aspect-[4/5] rounded-3xl overflow-hidden mb-6">
                  <img 
                    src={project.image} 
                    alt={project.title} 
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <span className="px-6 py-3 bg-white text-black rounded-full font-bold">View Case Study</span>
                  </div>
                </div>
                <span className="text-xs font-bold uppercase tracking-widest opacity-40 mb-2 block">{project.category}</span>
                <h3 className="text-2xl font-bold tracking-tight">{project.title}</h3>
              </motion.div>
            )) : (
              <div className="col-span-full text-center py-20 opacity-30">No projects found.</div>
            )}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-32 px-6 bg-[#0a0a0a]">
        <div className="max-w-7xl mx-auto text-center mb-20">
          <span className="text-xs font-bold uppercase tracking-widest opacity-40 mb-4 block">Pricing</span>
          <h2 className="text-5xl md:text-7xl font-bold tracking-tighter mb-6">
            {settings?.pricingTitle || "High-Converting Packages"}
          </h2>
          <p className="text-xl opacity-60 max-w-2xl mx-auto">
            Choose the perfect plan to elevate your digital presence.
          </p>
        </div>

        <div className="max-w-7xl mx-auto grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Starter */}
          <div className="relative p-8 rounded-[2.5rem] border border-white/10 bg-white/5 text-white flex flex-col">
            <div className="mb-6">
              <div className="w-10 h-10 rounded-full bg-green-500/20 flex items-center justify-center mb-4">
                <span className="text-lg">🟢</span>
              </div>
              <h3 className="text-xl font-bold mb-1">Starter</h3>
              <p className="text-xs opacity-50">Perfect for single page presence</p>
            </div>
            <div className="flex items-baseline gap-1 mb-8">
              <span className="text-3xl font-bold">299</span>
              <span className="text-sm opacity-60">THB</span>
            </div>
            <ul className="space-y-4 mb-10 flex-grow">
              {["1 Page", "Hosting + maintenance", "Basic support"].map((f, i) => (
                <li key={i} className="flex items-center gap-3 text-xs">
                  <Check className="w-3 h-3 text-amber-400" />
                  <span className="opacity-80">{f}</span>
                </li>
              ))}
            </ul>
            <button className="w-full py-3 rounded-full font-bold bg-white text-black hover:scale-[1.02] transition-transform text-sm">
              Get Started
            </button>
          </div>

          {/* Essential */}
          <div className="relative p-8 rounded-[2.5rem] border border-white/10 bg-white/5 text-white flex flex-col">
            <div className="mb-6">
              <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center mb-4">
                <span className="text-lg">⚪</span>
              </div>
              <h3 className="text-xl font-bold mb-1">Essential</h3>
              <p className="text-xs opacity-50">Comprehensive multi-page presence</p>
            </div>
            <div className="flex items-baseline gap-1 mb-8">
              <span className="text-3xl font-bold">749</span>
              <span className="text-sm opacity-60">THB</span>
            </div>
            <ul className="space-y-4 mb-10 flex-grow">
              {["3-5 pages", "Hosting + maintenance", "Basic support"].map((f, i) => (
                <li key={i} className="flex items-center gap-3 text-xs">
                  <Check className="w-3 h-3 text-amber-400" />
                  <span className="opacity-80">{f}</span>
                </li>
              ))}
            </ul>
            <button className="w-full py-3 rounded-full font-bold bg-white/10 text-white hover:bg-white/20 transition-colors text-sm">
              Get Started
            </button>
          </div>

          {/* Standard (Most Popular) */}
          <div className="relative p-8 rounded-[2.5rem] border-2 border-amber-500 bg-black text-white flex flex-col shadow-[0_0_40px_-10px_rgba(245,158,11,0.3)]">
            <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-amber-500 text-black text-[10px] font-bold uppercase tracking-widest rounded-full">
              Most Popular
            </div>
            <div className="mb-6">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center mb-4">
                <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
              </div>
              <h3 className="text-xl font-bold mb-1 text-amber-500">Standard</h3>
              <p className="text-xs opacity-50">Optimized growth architecture</p>
            </div>
            <div className="flex items-baseline gap-1 mb-8">
              <span className="text-4xl font-bold text-amber-500">799</span>
              <span className="text-sm opacity-60">THB</span>
            </div>
            <ul className="space-y-4 mb-10 flex-grow">
              {["3-5 Pages", "Hosting + maintenance", "CMS integration + maintenance", "Priority support"].map((f, i) => (
                <li key={i} className="flex items-center gap-3 text-xs">
                  <Check className="w-4 h-4 text-amber-500" />
                  <span className="opacity-90">{f}</span>
                </li>
              ))}
            </ul>
            <button className="w-full py-4 rounded-full font-bold bg-amber-500 text-black hover:scale-[1.02] transition-transform">
              Get Started
            </button>
          </div>

          {/* Premium */}
          <div className="relative p-8 rounded-[2.5rem] border border-white/10 bg-white/5 text-white flex flex-col overflow-hidden">
            <div className="absolute top-0 right-0 p-4">
              <span className="text-[10px] font-bold text-red-500 line-through opacity-50">2,499 THB</span>
            </div>
            <div className="mb-6">
              <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center mb-4">
                <span className="text-lg">🔴</span>
              </div>
              <h3 className="text-xl font-bold mb-1">Premium</h3>
              <p className="text-xs opacity-50">The ultimate digital orbit</p>
            </div>
            <div className="flex items-baseline gap-1 mb-8">
              <span className="text-3xl font-bold">1,999</span>
              <span className="text-sm opacity-60">THB</span>
            </div>
            <ul className="space-y-3 mb-10 flex-grow">
              {[
                "Everything in Standard",
                "SEO optimization",
                "Performance improvements",
                "Monthly design updates",
                "Fast priority support",
                "🤖 Chatbot (auto reply + lead capture)",
                "AI Voice Call Receptionist"
              ].map((f, i) => (
                <li key={i} className="flex items-start gap-3 text-[11px] leading-tight">
                  <Check className="w-3 h-3 text-amber-400 mt-0.5 shrink-0" />
                  <span className="opacity-80">{f}</span>
                </li>
              ))}
            </ul>
            <button className="w-full py-3 rounded-full font-bold bg-white text-black hover:scale-[1.02] transition-transform text-sm">
              Get Started
            </button>
          </div>
        </div>
      </section>

      {/* CTA / Contact */}
      <section id="contact" className="py-32 px-6 relative overflow-hidden">
        <div className="absolute inset-0 z-0">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-white/5 rounded-full blur-[120px]" />
        </div>
        <div className="max-w-4xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <h2 className="text-6xl md:text-8xl font-bold tracking-tighter mb-10">
              {settings?.contactTitle || "Ready to enter the orbit?"}
            </h2>
            <p className="text-xl opacity-60 mb-12 max-w-xl mx-auto">
              Let's build something extraordinary together. Our team is ready to transform your vision into a digital masterpiece.
            </p>
          </div>
          
          <form onSubmit={handleContactSubmit} className="liquid-glass p-10 rounded-[2.5rem] border border-white/10 max-w-2xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <div>
                <label className="block text-xs font-bold uppercase tracking-widest opacity-40 mb-2">Name</label>
                <input 
                  required
                  name="name"
                  type="text" 
                  placeholder="John Doe"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-widest opacity-40 mb-2">Email</label>
                <input 
                  required
                  name="email"
                  type="email" 
                  placeholder="john@example.com"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white transition-colors"
                />
              </div>
            </div>
            <div className="mb-8">
              <label className="block text-xs font-bold uppercase tracking-widest opacity-40 mb-2">Message</label>
              <textarea 
                required
                name="message"
                rows={4}
                placeholder="Tell us about your project..."
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white transition-colors resize-none"
              />
            </div>
            <button 
              disabled={contactStatus === 'sending'}
              className="w-full py-4 bg-white text-black rounded-full font-bold hover:scale-[1.02] transition-transform disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {contactStatus === 'sending' ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Send Message'}
            </button>
            {contactStatus === 'success' && <p className="text-center mt-4 text-green-400 text-sm">Message sent successfully!</p>}
            {contactStatus === 'error' && <p className="text-center mt-4 text-red-400 text-sm">Something went wrong. Please try again.</p>}
          </form>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-20 px-6 border-t border-white/10">
        <div className="max-w-7xl mx-auto grid md:grid-cols-4 gap-12 mb-20">
          <div className="col-span-2">
            <div className="flex items-center gap-2 mb-6">
              <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center">
                <Globe className="w-5 h-5 text-black" />
              </div>
              <span className="font-bold text-xl tracking-tighter">ORBIT</span>
            </div>
            <p className="text-lg opacity-50 max-w-xs">
              Designing and engineering the next generation of web experiences.
            </p>
          </div>
          <div>
            <h4 className="font-bold mb-6 uppercase text-xs tracking-widest opacity-40">Links</h4>
            <ul className="space-y-4 text-sm opacity-70">
              <li><a href="#services" className="hover:opacity-100">Services</a></li>
              <li><a href="#process" className="hover:opacity-100">Process</a></li>
              <li><a href="#pricing" className="hover:opacity-100">Pricing</a></li>
              <li><a href="#projects" className="hover:opacity-100">Projects</a></li>
              <li><Link to="/admin" className="hover:opacity-100">Admin Login</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold mb-6 uppercase text-xs tracking-widest opacity-40">Contact</h4>
            <ul className="space-y-4 text-sm opacity-70">
              <li>{settings?.agencyEmail || 'hello@orbitagency.com'}</li>
              <li>+1 (555) 000-0000</li>
              <li>San Francisco, CA</li>
            </ul>
          </div>
        </div>
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6 opacity-30 text-[10px] uppercase tracking-[0.2em]">
          <span>© {new Date().getFullYear()} Orbit Web Agency. All rights reserved.</span>
          <div className="flex gap-8">
            <a href="#">Privacy Policy</a>
            <a href="#">Terms of Service</a>
          </div>
        </div>
      </footer>
      <VoiceAgent />
        </>
      )}
    </div>
  );
}
