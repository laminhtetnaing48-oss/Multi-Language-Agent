import { useState, useEffect } from "react";
import { 
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  setDoc,
  serverTimestamp,
  getDocFromServer
} from "firebase/firestore";
import { signInWithPopup, signOut } from "firebase/auth";
import { useAuthState } from "react-firebase-hooks/auth";
import { db, auth, googleProvider, storage } from "../firebase";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { 
  Plus, 
  Trash2, 
  Edit2, 
  LogOut, 
  LayoutDashboard, 
  Briefcase, 
  Package, 
  Settings, 
  Mail,
  Loader2,
  Save,
  X,
  AlertCircle,
  ExternalLink,
  Upload,
  CalendarCheck
} from "lucide-react";
import { Link } from "react-router-dom";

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
  return errInfo;
}

const ADMIN_EMAILS = ["infinitehouseholdlife3@gmail.com", "laminhtetnaing48@gmail.com"];

export default function Admin() {
  const [user, loadingAuth] = useAuthState(auth);
  const [activeTab, setActiveTab] = useState<'projects' | 'packages' | 'settings' | 'contacts' | 'appointments'>('projects');
  const [projects, setProjects] = useState<any[]>([]);
  const [packages, setPackages] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [modalImageUrl, setModalImageUrl] = useState("");

  const handleFileUpload = async (file: File, path: string) => {
    setIsUploading(true);
    try {
      const storageRef = ref(storage, `${path}/${Date.now()}_${file.name}`);
      const snapshot = await uploadBytes(storageRef, file);
      const url = await getDownloadURL(snapshot.ref);
      return url;
    } catch (error) {
      console.error("Upload error:", error);
      setFirestoreError("Failed to upload file. Please check your storage rules.");
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  useEffect(() => {
    if (!user || !ADMIN_EMAILS.includes(user.email || "")) return;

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

    const unsubProjects = onSnapshot(query(collection(db, "projects"), orderBy("order", "asc")), (snap) => {
      setProjects(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "projects");
    });
    const unsubPackages = onSnapshot(query(collection(db, "packages"), orderBy("order", "asc")), (snap) => {
      setPackages(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "packages");
    });
    const unsubContacts = onSnapshot(query(collection(db, "contacts"), orderBy("createdAt", "desc")), (snap) => {
      setContacts(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "contacts");
    });
    const unsubAppointments = onSnapshot(query(collection(db, "appointments"), orderBy("createdAt", "desc")), (snap) => {
      setAppointments(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "appointments");
    });
    const unsubSettings = onSnapshot(doc(db, "settings", "global"), (d) => {
      if (d.exists()) setSettings(d.data());
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, "settings/global");
    });

    return () => {
      unsubProjects();
      unsubPackages();
      unsubContacts();
      unsubAppointments();
      unsubSettings();
    };
  }, [user]);

  const handleLogin = async () => {
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      if (error.code === 'auth/cancelled-popup-request') {
        setLoginError("A login request is already in progress. Please wait or check your open popups.");
      } else if (error.code === 'auth/popup-closed-by-user') {
        setLoginError("Login popup was closed. Please try again.");
      } else if (error.code === 'auth/popup-blocked') {
        setLoginError("The login popup was blocked by your browser. Please allow popups for this site and try again.");
      } else {
        console.error("Login error:", error);
        setLoginError("An error occurred during login. Please try again.");
      }
    } finally {
      // Add a small delay to prevent rapid clicks from triggering multiple requests
      setTimeout(() => setIsLoggingIn(false), 500);
    }
  };
  const handleLogout = () => signOut(auth);

  if (loadingAuth) return <div className="h-screen bg-black flex items-center justify-center"><Loader2 className="animate-spin" /></div>;

  if (!user) {
    return (
      <div className="h-screen bg-[#050505] text-white flex flex-col items-center justify-center p-6">
        <h1 className="text-4xl font-bold mb-8">Admin Login</h1>
        {loginError && (
          <div className="mb-6 p-4 bg-red-500/10 border border-red-500/50 rounded-2xl flex items-center gap-3 text-red-500 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            {loginError}
          </div>
        )}
        <button 
          onClick={handleLogin}
          disabled={isLoggingIn}
          className="px-8 py-4 bg-white text-black rounded-full font-bold hover:scale-105 transition-transform disabled:opacity-50 disabled:scale-100 flex items-center gap-2"
        >
          {isLoggingIn ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Signing in...
            </>
          ) : (
            "Sign in with Google"
          )}
        </button>

        <Link to="/" className="mt-8 text-sm font-medium opacity-50 hover:opacity-100 transition-opacity flex items-center gap-2">
          <ExternalLink className="w-4 h-4" /> Back to Site
        </Link>
      </div>
    );
  }

  if (!ADMIN_EMAILS.includes(user.email || "")) {
    return (
      <div className="h-screen bg-[#050505] text-white flex flex-col items-center justify-center p-6">
        <h1 className="text-4xl font-bold mb-4">Access Denied</h1>
        <p className="opacity-60 mb-8">Your account ({user.email}) does not have administrator privileges.</p>
        <button onClick={handleLogout} className="text-sm underline opacity-50 hover:opacity-100">Sign Out</button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050505] text-white flex">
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
      {/* Sidebar */}
      <aside className="w-64 border-r border-white/10 p-6 flex flex-col">
        <div className="flex items-center gap-2 mb-12">
          <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center">
            <LayoutDashboard className="w-5 h-5 text-black" />
          </div>
          <span className="font-bold text-xl tracking-tighter uppercase">Orbit Admin</span>
        </div>

        <Link to="/" className="flex items-center gap-3 px-4 py-3 mb-8 rounded-xl bg-white/5 border border-white/10 text-sm font-medium hover:bg-white/10 transition-colors">
          <ExternalLink className="w-5 h-5" /> Back to Site
        </Link>

        <nav className="flex-1 space-y-2">
          <button 
            onClick={() => setActiveTab('projects')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'projects' ? 'bg-white text-black' : 'hover:bg-white/5 opacity-60 hover:opacity-100'}`}
          >
            <Briefcase className="w-5 h-5" /> Projects
          </button>
          <button 
            onClick={() => setActiveTab('packages')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'packages' ? 'bg-white text-black' : 'hover:bg-white/5 opacity-60 hover:opacity-100'}`}
          >
            <Package className="w-5 h-5" /> Packages
          </button>
          <button 
            onClick={() => setActiveTab('contacts')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'contacts' ? 'bg-white text-black' : 'hover:bg-white/5 opacity-60 hover:opacity-100'}`}
          >
            <Mail className="w-5 h-5" /> Contacts
          </button>
          <button 
            onClick={() => setActiveTab('appointments')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'appointments' ? 'bg-white text-black' : 'hover:bg-white/5 opacity-60 hover:opacity-100'}`}
          >
            <CalendarCheck className="w-5 h-5" /> Appointments
          </button>
          <button 
            onClick={() => setActiveTab('settings')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'settings' ? 'bg-white text-black' : 'hover:bg-white/5 opacity-60 hover:opacity-100'}`}
          >
            <Settings className="w-5 h-5" /> Settings
          </button>
        </nav>

        <button 
          onClick={handleLogout}
          className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-red-500/10 text-red-400 transition-colors"
        >
          <LogOut className="w-5 h-5" /> Sign Out
        </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-12 overflow-y-auto">
              <header className="flex justify-between items-center mb-12">
          <h2 className="text-4xl font-bold capitalize">{activeTab}</h2>
          {(activeTab === 'projects' || activeTab === 'packages') && (
            <button 
              onClick={() => { 
                setIsAdding(true); 
                setEditingId(null); 
                setModalImageUrl("");
              }}
              className="px-6 py-3 bg-white text-black rounded-full font-bold flex items-center gap-2 hover:scale-105 transition-transform"
            >
              <Plus className="w-5 h-5" /> Add New
            </button>
          )}
        </header>

        {activeTab === 'projects' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map(p => (
              <div key={p.id} className="liquid-glass p-6 rounded-3xl border border-white/10 group">
                <img src={p.image} className="w-full aspect-video object-cover rounded-xl mb-4" />
                <h3 className="text-xl font-bold mb-1">{p.title}</h3>
                <p className="text-sm opacity-50 mb-4">{p.category}</p>
                <div className="flex gap-2">
                  <button onClick={() => { 
                    setEditingId(p.id); 
                    setIsAdding(true); 
                    setModalImageUrl(p.image || "");
                  }} className="p-2 hover:bg-white/10 rounded-lg"><Edit2 className="w-4 h-4" /></button>
                  <button onClick={() => deleteDoc(doc(db, "projects", p.id))} className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'packages' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {packages.map(p => (
              <div key={p.id} className="liquid-glass p-6 rounded-3xl border border-white/10">
                <h3 className="text-xl font-bold mb-1">{p.name}</h3>
                <p className="text-2xl font-bold mb-4">{p.price}</p>
                <ul className="text-sm opacity-50 mb-6 space-y-1">
                  {p.features?.map((f: string, i: number) => <li key={i}>• {f}</li>)}
                </ul>
                <div className="flex gap-2">
                  <button onClick={() => { setEditingId(p.id); setIsAdding(true); }} className="p-2 hover:bg-white/10 rounded-lg"><Edit2 className="w-4 h-4" /></button>
                  <button onClick={() => deleteDoc(doc(db, "packages", p.id))} className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'contacts' && (
          <div className="space-y-4">
            {contacts.map(c => (
              <div key={c.id} className="liquid-glass p-6 rounded-3xl border border-white/10">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="font-bold">{c.name}</h3>
                    <p className="text-sm opacity-50">{c.email}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-[10px] opacity-30 uppercase">{c.createdAt?.toDate().toLocaleString()}</span>
                    <button 
                      onClick={() => deleteDoc(doc(db, "contacts", c.id))}
                      className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors"
                      title="Delete Contact"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-sm opacity-70 leading-relaxed">{c.message}</p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'appointments' && (
          <div className="space-y-4">
            {appointments.map(a => (
              <div key={a.id} className="liquid-glass p-6 rounded-3xl border border-white/10">
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <div className="flex items-center gap-3 mb-1">
                      <h3 className="font-bold text-xl">{a.name}</h3>
                      <span className="px-3 py-1 bg-amber-500/10 text-amber-500 text-[10px] font-bold uppercase tracking-widest rounded-full border border-amber-500/20">AI Scheduled</span>
                    </div>
                    <p className="text-sm opacity-50">{a.email}</p>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold">{a.date}</div>
                    <div className="text-xs opacity-40">{a.time}</div>
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-6 mb-6">
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
                    <div className="text-[10px] uppercase tracking-widest opacity-30 mb-1">Service</div>
                    <div className="text-sm font-medium">{a.service || 'Not specified'}</div>
                  </div>
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
                    <div className="text-[10px] uppercase tracking-widest opacity-30 mb-1">Created At</div>
                    <div className="text-sm font-medium">{a.createdAt?.toDate().toLocaleString()}</div>
                  </div>
                </div>

                {a.notes && (
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
                    <div className="text-[10px] uppercase tracking-widest opacity-30 mb-1">Notes</div>
                    <p className="text-sm opacity-70 italic">"{a.notes}"</p>
                  </div>
                )}
                
                <div className="mt-6 flex justify-end">
                  <button 
                    onClick={() => deleteDoc(doc(db, "appointments", a.id))}
                    className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-red-400 hover:bg-red-500/10 rounded-xl transition-colors"
                  >
                    <Trash2 className="w-4 h-4" /> Delete Appointment
                  </button>
                </div>
              </div>
            ))}
            {appointments.length === 0 && (
              <div className="text-center py-20 opacity-30">
                <CalendarCheck className="w-12 h-12 mx-auto mb-4 opacity-20" />
                <p>No appointments scheduled yet.</p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="max-w-3xl liquid-glass p-10 rounded-[2.5rem] border border-white/10">
            <div className="space-y-8">
              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest opacity-40 mb-2">Agency Name</label>
                  <input 
                    value={settings.agencyName || ''} 
                    onChange={e => setSettings({...settings, agencyName: e.target.value})}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest opacity-40 mb-2">Agency Email</label>
                  <input 
                    value={settings.agencyEmail || ''} 
                    onChange={e => setSettings({...settings, agencyEmail: e.target.value})}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white"
                  />
                </div>
              </div>

              <div className="pt-6 border-t border-white/5">
                <h3 className="text-lg font-bold mb-6">Hero Section</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest opacity-40 mb-2">Hero Video</label>
                    <div className="flex gap-4">
                      <input 
                        value={settings.heroVideoUrl || ''} 
                        onChange={e => setSettings({...settings, heroVideoUrl: e.target.value})}
                        placeholder="Video URL"
                        className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white"
                      />
                      <div className="relative">
                        <input 
                          type="file" 
                          accept="video/*"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const url = await handleFileUpload(file, 'hero');
                              if (url) setSettings({...settings, heroVideoUrl: url});
                            }
                          }}
                          className="hidden"
                          id="hero-video-upload"
                        />
                        <label 
                          htmlFor="hero-video-upload"
                          className="flex items-center gap-2 px-6 py-3 bg-white/10 hover:bg-white/20 rounded-xl cursor-pointer transition-colors font-bold text-sm h-full"
                        >
                          {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                          Upload
                        </label>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest opacity-40 mb-2">Hero Badge Text</label>
                    <input 
                      value={settings.heroBadge || ''} 
                      onChange={e => setSettings({...settings, heroBadge: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest opacity-40 mb-2">Hero Title</label>
                    <textarea 
                      value={settings.heroTitle || ''} 
                      onChange={e => setSettings({...settings, heroTitle: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white h-32 resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest opacity-40 mb-2">Hero Description</label>
                    <textarea 
                      value={settings.heroDescription || ''} 
                      onChange={e => setSettings({...settings, heroDescription: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white h-24 resize-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-6 border-t border-white/5">
                <h3 className="text-lg font-bold mb-6">Section Titles</h3>
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest opacity-40 mb-2">Process Section Title</label>
                    <input 
                      value={settings.processTitle || ''} 
                      onChange={e => setSettings({...settings, processTitle: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest opacity-40 mb-2">Pricing Section Title</label>
                    <input 
                      value={settings.pricingTitle || ''} 
                      onChange={e => setSettings({...settings, pricingTitle: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest opacity-40 mb-2">Projects Section Title</label>
                    <input 
                      value={settings.projectsTitle || ''} 
                      onChange={e => setSettings({...settings, projectsTitle: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest opacity-40 mb-2">Contact Section Title</label>
                    <input 
                      value={settings.contactTitle || ''} 
                      onChange={e => setSettings({...settings, contactTitle: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-white"
                    />
                  </div>
                </div>
              </div>

              <button 
                onClick={async () => {
                  try {
                    await setDoc(doc(db, "settings", "global"), settings);
                    alert("Settings saved successfully!");
                  } catch (error: any) {
                    handleFirestoreError(error, OperationType.WRITE, "settings/global");
                  }
                }}
                className="w-full py-4 bg-white text-black rounded-full font-bold flex items-center justify-center gap-2 mt-8"
              >
                <Save className="w-5 h-5" /> Save All Settings
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Add/Edit Modal */}
      {isAdding && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="w-full max-w-xl liquid-glass-strong p-10 rounded-[2.5rem] border border-white/20">
            <div className="flex justify-between items-center mb-8">
              <h3 className="text-2xl font-bold">{editingId ? 'Edit' : 'Add'} {activeTab === 'projects' ? 'Project' : 'Package'}</h3>
              <button onClick={() => setIsAdding(false)}><X /></button>
            </div>
            
            <form onSubmit={async (e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              const data: any = {};
              formData.forEach((val, key) => {
                if (key === 'features') data[key] = (val as string).split(',').map(s => s.trim());
                else if (key === 'order') data[key] = Number(val);
                else if (key === 'popular') data[key] = val === 'on';
                else data[key] = val;
              });

              try {
                if (editingId) {
                  await updateDoc(doc(db, activeTab, editingId), data);
                } else {
                  await addDoc(collection(db, activeTab), data);
                }
                setIsAdding(false);
              } catch (error: any) {
                handleFirestoreError(error, OperationType.WRITE, `${activeTab}/${editingId || 'new'}`);
              }
            }}>
              <div className="space-y-4">
                {activeTab === 'projects' ? (
                  <>
                    <input name="title" defaultValue={projects.find(p => p.id === editingId)?.title} placeholder="Title" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3" required />
                    <input name="category" defaultValue={projects.find(p => p.id === editingId)?.category} placeholder="Category" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3" required />
                    <div className="flex gap-4">
                      <input 
                        name="image" 
                        value={modalImageUrl} 
                        onChange={e => setModalImageUrl(e.target.value)}
                        placeholder="Image URL" 
                        className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3" 
                        required 
                      />
                      <div className="relative">
                        <input 
                          type="file" 
                          accept="image/*"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const url = await handleFileUpload(file, 'projects');
                              if (url) setModalImageUrl(url);
                            }
                          }}
                          className="hidden"
                          id="project-image-upload"
                        />
                        <label 
                          htmlFor="project-image-upload"
                          className="flex items-center gap-2 px-6 py-3 bg-white/10 hover:bg-white/20 rounded-xl cursor-pointer transition-colors font-bold text-sm h-full"
                        >
                          {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                          Upload
                        </label>
                      </div>
                    </div>
                    <input name="order" type="number" defaultValue={projects.find(p => p.id === editingId)?.order || 0} placeholder="Order" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3" required />
                  </>
                ) : (
                  <>
                    <input name="name" defaultValue={packages.find(p => p.id === editingId)?.name} placeholder="Name" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3" required />
                    <input name="price" defaultValue={packages.find(p => p.id === editingId)?.price} placeholder="Price" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3" required />
                    <textarea name="features" defaultValue={packages.find(p => p.id === editingId)?.features?.join(', ')} placeholder="Features (comma separated)" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3" required />
                    <div className="flex items-center gap-2">
                      <input name="popular" type="checkbox" defaultChecked={packages.find(p => p.id === editingId)?.popular} />
                      <label className="text-sm opacity-60">Most Popular</label>
                    </div>
                    <input name="order" type="number" defaultValue={packages.find(p => p.id === editingId)?.order || 0} placeholder="Order" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3" required />
                  </>
                )}
                <button className="w-full py-4 bg-white text-black rounded-full font-bold">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
