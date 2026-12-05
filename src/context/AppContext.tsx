import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import { 
  AppState, 
  User, 
  Equipment, 
  BorrowRequest, 
  RequestStatus, 
  ArrivalRecord, 
  EquipmentConditionAction, 
  computeAvailableUnits, 
  computeTotalUnits, 
  getEquipmentAvailable, 
  getEquipmentTotal 
} from '../types';
import { DEFAULT_SPORT_CATEGORIES } from '../data/categoryData';
import { db } from '../firebase';
import { 
  collection, 
  doc, 
  onSnapshot, 
  setDoc, 
  updateDoc, 
  writeBatch,
  getDocs,
  deleteDoc
} from 'firebase/firestore';

const stripUndefined = <T extends Record<string, any>>(obj: T): T => {
  const cleaned: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) cleaned[k] = v;
  }
  return cleaned as T;
};

interface AppContextType extends AppState {
  arrivalRecords: ArrivalRecord[];
  sportCategories: string[];
  customCategories: string[];
  addCustomCategory: (name: string) => void;
  removeCustomCategory: (name: string) => void;
  setView: (view: AppState['currentView']) => void;
  login: (user: User) => void;
  logout: () => void;
  registerUser: (user: User) => Promise<void>;
  updateUserStatus: (userId: string, status: User['status']) => Promise<void>;
  updateUserDetails: (userId: string, updates: Partial<User>) => Promise<void>;
  deleteUser: (userId: string) => Promise<void>;
  clearAllUsers: () => Promise<void>;
  addEquipment: (equipment: Equipment) => Promise<{ merged: boolean; equipmentId: string }>;
  updateEquipment: (equipmentId: string, updates: Partial<Equipment>) => Promise<void>;
  updateEquipmentCondition: (equipmentId: string, action: EquipmentConditionAction, quantity: number) => Promise<void>;
  deleteEquipment: (equipmentId: string) => Promise<void>;
  submitBorrowRequest: (request: BorrowRequest) => Promise<void>;
  updateRequestStatus: (requestId: string, status: RequestStatus, returnCondition?: 'Good' | 'Damaged') => Promise<void>;
  deleteRequest: (requestId: string) => Promise<void>;
  clearAllRequests: () => Promise<void>;
  clearActiveBorrowers: () => Promise<void>;
  addArrivalRecord: (record: ArrivalRecord) => Promise<void>;
  deleteArrivalRecord: (recordId: string) => Promise<void>;
  clearArrivalRecords: () => Promise<void>;
  clearData: () => Promise<boolean>;
  toggleTheme: () => void;
  isSyncing: boolean;
}

const initialUsers: User[] = [
  { id: 'admin', name: 'Dr. Janice D. Ballera', role: 'admin', status: 'approved', password: 'admin' }
];

const initialEquipment: Equipment[] = [
  // Badminton
  { id: 'eq-doc-bad-1', equipmentCode: 'BAD-001', name: 'Shuttlecock Feathers (RSL Silver, Tube)', category: 'Badminton', total: 3, available: 3, borrowed: 0, inRepair: 0, damaged: 0, location: 'Gymnasium Storage Rm A', lastChecked: 'Aug 24', description: 'Shape: Conical with rounded cork base. Color: White feathers, tan cork.' },
  { id: 'eq-doc-bad-2', equipmentCode: 'BAD-002', name: 'Plastic Shuttle (Yonex Mavis 10)', category: 'Badminton', total: 0, available: 0, borrowed: 0, inRepair: 0, damaged: 0, location: 'Gymnasium Storage Rm A', lastChecked: 'Aug 24', description: 'Shape: Conical. Color: Neon Yellow. Material: Nylon plastic skirt.' },
  { id: 'eq-doc-bad-3', equipmentCode: 'BAD-003', name: 'Badminton Racket (28lbs max, 80g)', category: 'Badminton', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Gymnasium Storage Rm A', lastChecked: 'Aug 24' },
  { id: 'eq-doc-bad-4', equipmentCode: 'BAD-004', name: 'Badminton Over Grip', category: 'Badminton', total: 5, available: 5, borrowed: 0, inRepair: 0, damaged: 0, location: 'Gymnasium Storage Rm A', lastChecked: 'Aug 24' },
  { id: 'eq-doc-bad-5', equipmentCode: 'BAD-005', name: 'Badminton Net', category: 'Badminton', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Indoor Court Locker', lastChecked: 'Aug 24' },

  // Sepak Takraw
  { id: 'eq-doc-st-1', equipmentCode: 'ST-001', name: 'Takraw Ball (Men)', category: 'Sepak Takraw', total: 1, available: 1, borrowed: 0, inRepair: 0, damaged: 0, location: 'Outdoor Court Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-st-2', equipmentCode: 'ST-002', name: 'Takraw Ball (Women)', category: 'Sepak Takraw', total: 1, available: 1, borrowed: 0, inRepair: 0, damaged: 0, location: 'Outdoor Court Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-st-3', equipmentCode: 'ST-003', name: 'Takraw Net', category: 'Sepak Takraw', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Outdoor Court Storage', lastChecked: 'Aug 24' },

  // Volleyball
  { id: 'eq-doc-vb-1', equipmentCode: 'VB-001', name: 'Volleyball Net', category: 'Volleyball', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-vb-2', equipmentCode: 'VB-002', name: 'Volleyball', category: 'Volleyball', total: 5, available: 5, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-vb-3', equipmentCode: 'VB-003', name: 'Kneepad & Elbow pad', category: 'Volleyball', total: 4, available: 4, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-vb-4', equipmentCode: 'VB-004', name: 'Volleyball Posts', category: 'Volleyball', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-vb-5', equipmentCode: 'VB-005', name: 'Volleyball Antennae', category: 'Volleyball', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },

  // Basketball
  { id: 'eq-doc-bb-1', equipmentCode: 'BB-001', name: 'Basketball', category: 'Basketball', total: 3, available: 3, borrowed: 0, inRepair: 0, damaged: 0, location: 'Main Sports Storage - Shelf 3', lastChecked: 'Aug 24', description: 'Shape: Spherical. Color: Orange with black ribs. Standard Size 7.' },
  { id: 'eq-doc-bb-2', equipmentCode: 'BB-002', name: 'Basketball Ring', category: 'Basketball', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Main Sports Storage - Heavy Eq', lastChecked: 'Aug 24', description: 'Shape: Circular hoop. Color: Orange. Material: Heavy-duty steel.' },
  { id: 'eq-doc-bb-3', equipmentCode: 'BB-003', name: 'Basketball Net', category: 'Basketball', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Main Sports Storage - Shelf 3', lastChecked: 'Aug 24' },
  { id: 'eq-doc-bb-4', equipmentCode: 'BB-004', name: 'Basketball Ring Net', category: 'Basketball', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Main Sports Storage - Shelf 3', lastChecked: 'Aug 24' },
  { id: 'eq-doc-bb-5', equipmentCode: 'BB-005', name: 'Basketball Fiberglass Board', category: 'Basketball', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Main Sports Storage - Heavy Eq', lastChecked: 'Aug 24' },

  // Tournament Chess
  { id: 'eq-doc-ch-1', equipmentCode: 'CH-001', name: 'Chessboard', category: 'Chess', total: 4, available: 4, borrowed: 0, inRepair: 0, damaged: 0, location: 'Student Lounge Cabinet', lastChecked: 'Aug 24' },
  { id: 'eq-doc-ch-2', equipmentCode: 'CH-002', name: 'Chess Mat', category: 'Chess', total: 4, available: 4, borrowed: 0, inRepair: 0, damaged: 0, location: 'Student Lounge Cabinet', lastChecked: 'Aug 24' },

  // Taekwondo
  { id: 'eq-doc-tk-1', equipmentCode: 'TK-001', name: 'Rubber Matting', category: 'Taekwondo', total: 20, available: 20, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-tk-2', equipmentCode: 'TK-002', name: 'Head Gear', category: 'Taekwondo', total: 3, available: 3, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-tk-3', equipmentCode: 'TK-003', name: 'Body Armor', category: 'Taekwondo', total: 4, available: 4, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-tk-4', equipmentCode: 'TK-004', name: 'Arm Guard', category: 'Taekwondo', total: 4, available: 4, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-tk-5', equipmentCode: 'TK-005', name: 'Leg Guard', category: 'Taekwondo', total: 4, available: 4, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-tk-6', equipmentCode: 'TK-006', name: 'Gloves', category: 'Taekwondo', total: 8, available: 8, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-tk-7', equipmentCode: 'TK-007', name: 'Foot Gloves', category: 'Taekwondo', total: 8, available: 8, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-tk-8', equipmentCode: 'TK-008', name: 'Groin Guards (Men)', category: 'Taekwondo', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-tk-9', equipmentCode: 'TK-009', name: 'Groin Guards (Women)', category: 'Taekwondo', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-tk-10', equipmentCode: 'TK-010', name: 'Kicking Pad', category: 'Taekwondo', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-tk-11', equipmentCode: 'TK-011', name: 'Powder Kick Bag', category: 'Taekwondo', total: 3, available: 3, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },

  // Table Tennis
  { id: 'eq-doc-tt-1', equipmentCode: 'TT-001', name: 'Pingpong Table', category: 'Table Tennis', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-tt-2', equipmentCode: 'TT-002', name: 'Table Tennis Racket', category: 'Table Tennis', total: 4, available: 4, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-tt-3', equipmentCode: 'TT-003', name: 'Table Tennis Net Pole Set', category: 'Table Tennis', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-tt-4', equipmentCode: 'TT-004', name: 'Table Tennis Balls (Box)', category: 'Table Tennis', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },

  // Office supplies
  { id: 'eq-doc-off-1', equipmentCode: 'OFF-001', name: 'Masking Tape', category: 'Office Supplies', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-off-2', equipmentCode: 'OFF-002', name: 'Bond Paper (Ream)', category: 'Office Supplies', total: 3, available: 3, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-off-3', equipmentCode: 'OFF-003', name: 'Stapler', category: 'Office Supplies', total: 1, available: 1, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-off-4', equipmentCode: 'OFF-004', name: 'Stapler Wire (Box)', category: 'Office Supplies', total: 1, available: 1, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },

  // Athletics
  { id: 'eq-doc-ath-1', equipmentCode: 'ATH-001', name: 'Spike Shoes (Pairs)', category: 'Athletics', total: 2, available: 2, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },

  // Arnis
  { id: 'eq-doc-arn-1', equipmentCode: 'ARN-001', name: 'Head Gear', category: 'Arnis', total: 1, available: 1, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-arn-2', equipmentCode: 'ARN-002', name: 'Body Gear', category: 'Arnis', total: 1, available: 1, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' },
  { id: 'eq-doc-arn-3', equipmentCode: 'ARN-003', name: 'Arnis Stick', category: 'Arnis', total: 5, available: 5, borrowed: 0, inRepair: 0, damaged: 0, location: 'Storage', lastChecked: 'Aug 24' }
];

const initialRequests: BorrowRequest[] = [];

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentView, setCurrentView] = useState<AppState['currentView']>(() => {
    const saved = localStorage.getItem('csu_current_view') as AppState['currentView'] | null;
    return saved || 'landing';
  });

  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('csu_current_user');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return null;
      }
    }
    return null;
  });

  const [users, setUsers] = useState<User[]>(initialUsers);
  const [equipment, setEquipment] = useState<Equipment[]>(initialEquipment);

  useEffect(() => {
    const hasMissingCode = equipment.some(e => !e.equipmentCode || e.equipmentCode === 'EQ-0000');
    if (hasMissingCode) {
      const normalized = equipment.map((eq, idx) => {
        if (!eq.equipmentCode || eq.equipmentCode === 'EQ-0000') {
          const prefix = eq.category ? eq.category.substring(0, 3).toUpperCase() : 'EQ';
          return { ...eq, equipmentCode: `${prefix}-${String(idx + 1).padStart(3, '0')}` };
        }
        return eq;
      });
      setEquipment(normalized);
    }
  }, [equipment]);
  const [requests, setRequests] = useState<BorrowRequest[]>(initialRequests);
  const [arrivalRecords, setArrivalRecords] = useState<ArrivalRecord[]>([]);
  const [customCategories, setCustomCategories] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('csu_custom_categories');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((c): c is string => typeof c === 'string' && c.trim().length > 0);
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('csu_theme') as 'dark' | 'light' | null;
    return saved || 'dark';
  });
  const [isSyncing, setIsSyncing] = useState<boolean>(true);

  const sportCategories = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    const addUnique = (cat: string) => {
      const trimmed = cat.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(trimmed);
      }
    };
    DEFAULT_SPORT_CATEGORIES.forEach(addUnique);
    equipment.forEach(eq => {
      if (eq.category) addUnique(eq.category);
    });
    customCategories.forEach(addUnique);
    return result;
  }, [equipment, customCategories]);

  const addCustomCategory = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (sportCategories.some(c => c.toLowerCase() === trimmed.toLowerCase())) return;
    setCustomCategories(prev => {
      const next = [...prev, trimmed];
      localStorage.setItem('csu_custom_categories', JSON.stringify(next));
      return next;
    });
  };

  const removeCustomCategory = (name: string) => {
    const trimmed = name.trim().toLowerCase();
    setCustomCategories(prev => {
      const next = prev.filter(c => c.trim().toLowerCase() !== trimmed);
      localStorage.setItem('csu_custom_categories', JSON.stringify(next));
      return next;
    });
  };

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('csu_theme', next);
  };

  const setView = (view: AppState['currentView']) => {
    setCurrentView(view);
    localStorage.setItem('csu_current_view', view);
  };

  // Real-time Cloud Synchronization with Firestore
  useEffect(() => {
    let seededUsers = localStorage.getItem('csu_seeded_users') === 'true';
    let seededEquipment = localStorage.getItem('csu_seeded_equipment') === 'true';
    let seededRequests = localStorage.getItem('csu_seeded_requests') === 'true';

    // 1. Listen to Users Collection
    const usersColRef = collection(db, 'users');
    const unsubUsers = onSnapshot(usersColRef, async (snapshot) => {
      if (snapshot.empty && !seededUsers) {
        seededUsers = true;
        localStorage.setItem('csu_seeded_users', 'true');
        try {
          const batch = writeBatch(db);
          for (const u of initialUsers) {
            batch.set(doc(db, 'users', u.id), u);
          }
          await batch.commit();
        } catch (err) {
          console.error('Error seeding initial users:', err);
        }
      } else if (!snapshot.empty) {
        const loadedUsers: User[] = [];
        snapshot.forEach((d) => {
          loadedUsers.push(d.data() as User);
        });
        setUsers(loadedUsers);

        // Keep current logged in user profile updated if changed on another device
        if (currentUser) {
          const updatedProfile = loadedUsers.find(u => u.id === currentUser.id);
          if (updatedProfile) {
            setCurrentUser(updatedProfile);
            localStorage.setItem('csu_current_user', JSON.stringify(updatedProfile));
          }
        }
      }
      setIsSyncing(false);
    }, (err) => {
      console.warn('Users sync warning (using local state fallback):', err);
      setIsSyncing(false);
    });

    // 2. Listen to Equipment Collection
    const equipmentColRef = collection(db, 'equipment');
    const unsubEquipment = onSnapshot(equipmentColRef, async (snapshot) => {
      if (snapshot.empty && !seededEquipment) {
        seededEquipment = true;
        localStorage.setItem('csu_seeded_equipment', 'true');
        try {
          const batch = writeBatch(db);
          for (const eq of initialEquipment) {
            batch.set(doc(db, 'equipment', eq.id), eq);
          }
          await batch.commit();
          setEquipment(initialEquipment);
        } catch (err) {
          console.error('Error seeding initial equipment:', err);
        }
      } else if (!snapshot.empty) {
        const loadedEquipment: Equipment[] = [];
        snapshot.forEach((d) => {
          const eqData = d.data() as Equipment;
          if (!eqData.equipmentCode || eqData.equipmentCode === 'EQ-0000') {
            const prefix = eqData.category ? eqData.category.substring(0, 3).toUpperCase() : 'EQ';
            eqData.equipmentCode = `${prefix}-${eqData.id.slice(-4).toUpperCase() || '001'}`;
          }
          // Stock calculation: When there is damage, it is subtracted from total units:
          // Total Units = Registered Total - Damaged Quantity
          // Available Units = Total Units - (In Repair Quantity + Borrowed Quantity)
          const safeDamaged = Math.max(0, eqData.damaged || 0);
          const safeInRepair = Math.max(0, eqData.inRepair || 0);
          const safeBorrowed = Math.max(0, eqData.borrowed || 0);

          // If registeredTotal is not yet stored, derive it:
          const safeRegisteredTotal = eqData.registeredTotal !== undefined
            ? Math.max(0, eqData.registeredTotal)
            : Math.max(eqData.total || 0, safeDamaged + safeInRepair + safeBorrowed);

          const safeTotalUnits = computeTotalUnits(safeRegisteredTotal, safeDamaged);
          const safeAvailable = Math.max(0, safeTotalUnits - safeInRepair - safeBorrowed);

          eqData.registeredTotal = safeRegisteredTotal;
          eqData.total = safeTotalUnits;
          eqData.damaged = safeDamaged;
          eqData.inRepair = safeInRepair;
          eqData.borrowed = safeBorrowed;
          eqData.available = safeAvailable;
          loadedEquipment.push(eqData);
        });
        setEquipment(loadedEquipment);
      }
    }, (err) => {
      console.warn('Equipment sync warning:', err);
    });

    // 3. Listen to Requests Collection
    const requestsColRef = collection(db, 'requests');
    const unsubRequests = onSnapshot(requestsColRef, async (snapshot) => {
      if (snapshot.empty && !seededRequests) {
        seededRequests = true;
        localStorage.setItem('csu_seeded_requests', 'true');
        try {
          const batch = writeBatch(db);
          for (const r of initialRequests) {
            batch.set(doc(db, 'requests', r.id), r);
          }
          await batch.commit();
        } catch (err) {
          console.error('Error seeding initial requests:', err);
        }
      } else if (!snapshot.empty) {
        const loadedRequests: BorrowRequest[] = [];
        const now = new Date();
        snapshot.forEach((d) => {
          const req = d.data() as BorrowRequest;
          if (req.status === 'pending') {
            const returnTime = new Date(req.returnDate);
            const pickupTime = new Date(req.pickupDate);
            if ((!isNaN(returnTime.getTime()) && returnTime < now) || (isNaN(returnTime.getTime()) && !isNaN(pickupTime.getTime()) && pickupTime < now)) {
              req.status = 'expired';
              updateDoc(doc(db, 'requests', req.id), { status: 'expired' }).catch(err => console.error('Failed to expire request:', err));
            }
          }
          loadedRequests.push(req);
        });
        // Sort newest first
        loadedRequests.sort((a, b) => new Date(b.requestDate).getTime() - new Date(a.requestDate).getTime());
        setRequests(loadedRequests);
      } else {
        setRequests([]);
      }
    }, (err) => {
      console.warn('Requests sync warning:', err);
    });

    // 4. Listen to Arrivals Collection
    const arrivalsColRef = collection(db, 'arrivals');
    const unsubArrivals = onSnapshot(arrivalsColRef, (snapshot) => {
      const loadedArrivals: ArrivalRecord[] = [];
      snapshot.forEach((d) => {
        loadedArrivals.push(d.data() as ArrivalRecord);
      });
      loadedArrivals.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setArrivalRecords(loadedArrivals);
    }, (err) => {
      console.warn('Arrivals sync warning:', err);
    });

    return () => {
      unsubUsers();
      unsubEquipment();
      unsubRequests();
      unsubArrivals();
    };
  }, []);

  const login = (user: User) => {
    setCurrentUser(user);
    localStorage.setItem('csu_current_user', JSON.stringify(user));
    const targetView = user.role === 'admin' ? 'admin_dashboard' : 'borrower_dashboard';
    setView(targetView);
  };

  const logout = () => {
    setCurrentUser(null);
    localStorage.removeItem('csu_current_user');
    setView('landing');
  };

  const registerUser = async (user: User) => {
    // Update local state immediately for fast feedback
    setUsers(prev => [...prev.filter(u => u.id !== user.id), user]);
    
    // Save to Firestore
    try {
      await setDoc(doc(db, 'users', user.id), user);
    } catch (err) {
      console.error('Failed to save user to Firestore:', err);
    }
  };

  const updateUserDetails = async (userId: string, updates: Partial<User>) => {
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, ...updates } : u));
    if (currentUser?.id === userId) {
      const updatedUser = { ...currentUser, ...updates };
      setCurrentUser(updatedUser);
      localStorage.setItem('csu_current_user', JSON.stringify(updatedUser));
    }
    try {
      await updateDoc(doc(db, 'users', userId), updates);
    } catch (err) {
      console.error('Failed to update user details in Firestore:', err);
    }
  };

  const updateUserStatus = async (userId: string, status: User['status']) => {
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, status } : u));
    try {
      await updateDoc(doc(db, 'users', userId), { status });
    } catch (err) {
      console.error('Failed to update user status in Firestore:', err);
    }
  };

  const addEquipment = async (newEq: Equipment): Promise<{ merged: boolean; equipmentId: string }> => {
    const normalizedName = newEq.name.trim().toLowerCase();
    const normalizedCategory = newEq.category.trim().toLowerCase();

    const existing = equipment.find(
      e => e.name.trim().toLowerCase() === normalizedName && e.category.trim().toLowerCase() === normalizedCategory
    );

    if (existing) {
      const priorRegistered = existing.registeredTotal !== undefined
        ? existing.registeredTotal
        : Math.max(0, (existing.total || 0) + (existing.damaged || 0));
      const updatedRegisteredTotal = priorRegistered + Math.max(0, newEq.total || 0);
      const updatedInRepair = Math.max(0, (existing.inRepair || 0) + (newEq.inRepair || 0));
      const updatedDamaged = Math.max(0, (existing.damaged || 0) + (newEq.damaged || 0));
      const updatedBorrowed = Math.max(0, existing.borrowed || 0);

      // When there is damage, it is subtracted from total units:
      const updatedTotal = computeTotalUnits(updatedRegisteredTotal, updatedDamaged);
      const updatedAvailable = Math.max(0, updatedTotal - updatedBorrowed - updatedInRepair);

      const priorCodes = existing.equipmentCodes && existing.equipmentCodes.length > 0
        ? existing.equipmentCodes
        : existing.equipmentCode
          ? [existing.equipmentCode]
          : [];
      const incomingCodes = newEq.equipmentCodes && newEq.equipmentCodes.length > 0
        ? newEq.equipmentCodes
        : newEq.equipmentCode
          ? [newEq.equipmentCode]
          : [];

      const mergedCodes = [...priorCodes];
      for (const code of incomingCodes) {
        const cleanCode = code.trim();
        if (cleanCode && !mergedCodes.some(c => c.toLowerCase() === cleanCode.toLowerCase())) {
          mergedCodes.push(cleanCode);
        }
      }

      const lastChecked = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      const mergedUpdates: Partial<Equipment> = stripUndefined({
        registeredTotal: updatedRegisteredTotal,
        total: updatedTotal,
        available: updatedAvailable,
        inRepair: updatedInRepair,
        damaged: updatedDamaged,
        borrowed: updatedBorrowed,
        equipmentCodes: mergedCodes,
        location: newEq.location?.trim() || existing.location,
        description: newEq.description?.trim() || existing.description,
        lastChecked
      });

      setEquipment(prev => prev.map(e => e.id === existing.id ? { ...e, ...mergedUpdates } : e));

      try {
        await updateDoc(doc(db, 'equipment', existing.id), mergedUpdates);
      } catch (err) {
        console.error('Failed to merge/restock equipment in Firestore:', err);
      }
      return { merged: true, equipmentId: existing.id };
    } else {
      const safeRegistered = Math.max(0, newEq.registeredTotal ?? newEq.total ?? 0);
      const safeInRepair = Math.max(0, newEq.inRepair || 0);
      const safeDamaged = Math.max(0, newEq.damaged || 0);
      const safeBorrowed = 0;
      const safeTotal = computeTotalUnits(safeRegistered, safeDamaged);
      const safeAvailable = Math.max(0, safeTotal - safeInRepair - safeBorrowed);
      const cleanNewEq = stripUndefined({
        ...newEq,
        registeredTotal: safeRegistered,
        total: safeTotal,
        available: safeAvailable,
        inRepair: safeInRepair,
        damaged: safeDamaged,
        borrowed: safeBorrowed,
        name: newEq.name.trim(),
        category: newEq.category.trim(),
        equipmentCodes: newEq.equipmentCodes && newEq.equipmentCodes.length > 0
          ? newEq.equipmentCodes.map(c => c.trim()).filter(Boolean)
          : newEq.equipmentCode
            ? [newEq.equipmentCode.trim()]
            : []
      });
      setEquipment(prev => [...prev, cleanNewEq]);
      try {
        await setDoc(doc(db, 'equipment', cleanNewEq.id), cleanNewEq);
      } catch (err) {
        console.error('Failed to add equipment to Firestore:', err);
      }
      return { merged: false, equipmentId: cleanNewEq.id };
    }
  };

  const updateEquipment = async (equipmentId: string, updates: Partial<Equipment>) => {
    const eq = equipment.find(e => e.id === equipmentId);
    if (!eq) return;

    if (updates.equipmentCode) {
      const duplicateCode = equipment.find(
        e => e.equipmentCode && e.equipmentCode.toLowerCase() === updates.equipmentCode!.toLowerCase() && e.id !== equipmentId
      );
      if (duplicateCode) {
        console.warn(`Equipment Code "${updates.equipmentCode}" already exists.`);
      }
    }

    const targetDamaged = updates.damaged !== undefined ? Math.max(0, updates.damaged) : (eq.damaged || 0);
    const targetInRepair = updates.inRepair !== undefined ? Math.max(0, updates.inRepair) : (eq.inRepair || 0);
    const targetBorrowed = updates.borrowed !== undefined ? Math.max(0, updates.borrowed) : (eq.borrowed || 0);

    const targetRegisteredTotal = updates.registeredTotal !== undefined
      ? Math.max(0, updates.registeredTotal)
      : updates.total !== undefined
        ? Math.max(0, updates.total + targetDamaged)
        : eq.registeredTotal !== undefined
          ? eq.registeredTotal
          : Math.max(0, (eq.total || 0) + targetDamaged);

    // When there is damage, it will be subtracted from the total units:
    const targetTotal = computeTotalUnits(targetRegisteredTotal, targetDamaged);
    const targetAvailable = Math.max(0, targetTotal - targetBorrowed - targetInRepair);

    const mergedUpdates: Partial<Equipment> = stripUndefined({
      ...updates,
      registeredTotal: targetRegisteredTotal,
      total: targetTotal,
      damaged: targetDamaged,
      inRepair: targetInRepair,
      borrowed: targetBorrowed,
      available: targetAvailable,
      lastChecked: updates.lastChecked || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    });

    setEquipment(prev => prev.map(e => e.id === equipmentId ? { ...e, ...mergedUpdates } : e));
    try {
      await updateDoc(doc(db, 'equipment', equipmentId), mergedUpdates);
    } catch (err) {
      console.error('Failed to update equipment in Firestore:', err);
    }
  };

  /**
   * Stock Condition Accounting Rule:
   * When there is damage, it is subtracted from the total units.
   * Total Units = Registered Total - Damaged Quantity.
   * Available Units = Total Units - (Under Repair Quantity + Borrowed Quantity).
   * Marking units as Damaged increments Damaged count and subtracts from Total Units & Available Units.
   * Restoring damaged units decrements Damaged count and restores Total Units & Available Units.
   */
  const updateEquipmentCondition = async (
    equipmentId: string,
    action: EquipmentConditionAction,
    quantity: number
  ) => {
    const eq = equipment.find(e => e.id === equipmentId);
    if (!eq) return;

    const requestedQty = Math.max(0, Math.floor(quantity));
    if (requestedQty === 0) return;

    const currentDamaged = Math.max(0, eq.damaged || 0);
    const currentInRepair = Math.max(0, eq.inRepair || 0);
    const currentBorrowed = Math.max(0, eq.borrowed || 0);

    const currentRegisteredTotal = eq.registeredTotal !== undefined
      ? Math.max(0, eq.registeredTotal)
      : Math.max(0, (eq.total || 0) + currentDamaged);

    const currentTotalUnits = computeTotalUnits(currentRegisteredTotal, currentDamaged);
    const currentAvailable = Math.max(0, currentTotalUnits - currentBorrowed - currentInRepair);

    let nextDamaged = currentDamaged;
    let nextInRepair = currentInRepair;

    if (action === 'mark_damaged') {
      const qty = Math.min(requestedQty, currentAvailable);
      if (qty <= 0) return;
      nextDamaged += qty;
    } else if (action === 'mark_repair') {
      const qty = Math.min(requestedQty, currentAvailable);
      if (qty <= 0) return;
      nextInRepair += qty;
    } else if (action === 'move_damaged_to_repair') {
      const qty = Math.min(requestedQty, currentDamaged);
      if (qty <= 0) return;
      nextDamaged -= qty;
      nextInRepair += qty;
    } else if (action === 'restore_from_repair') {
      const qty = Math.min(requestedQty, currentInRepair);
      if (qty <= 0) return;
      nextInRepair -= qty;
    } else if (action === 'restore_from_damaged') {
      const qty = Math.min(requestedQty, currentDamaged);
      if (qty <= 0) return;
      nextDamaged -= qty;
    }

    // When there is damage, it is subtracted from the total units:
    const nextTotalUnits = computeTotalUnits(currentRegisteredTotal, nextDamaged);
    const nextAvailable = Math.max(0, nextTotalUnits - currentBorrowed - nextInRepair);

    const updates: Partial<Equipment> = {
      registeredTotal: currentRegisteredTotal,
      total: nextTotalUnits, // Damaged subtracted from total units!
      available: nextAvailable,
      inRepair: nextInRepair,
      damaged: nextDamaged,
      borrowed: currentBorrowed,
      lastChecked: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    };

    setEquipment(prev => prev.map(e => e.id === equipmentId ? { ...e, ...updates } : e));
    try {
      await updateDoc(doc(db, 'equipment', equipmentId), updates);
    } catch (err) {
      console.error('Failed to update equipment condition in Firestore:', err);
    }
  };

  const deleteEquipment = async (equipmentId: string) => {
    setEquipment(prev => prev.filter(e => e.id !== equipmentId));
    try {
      await deleteDoc(doc(db, 'equipment', equipmentId));
    } catch (err) {
      console.error('Failed to delete equipment from Firestore:', err);
    }
  };

  const submitBorrowRequest = async (request: BorrowRequest) => {
    setRequests(prev => [request, ...prev]);
    try {
      await setDoc(doc(db, 'requests', request.id), request);
    } catch (err) {
      console.error('Failed to submit borrow request to Firestore:', err);
    }
  };

  const updateRequestStatus = async (requestId: string, status: RequestStatus, returnCondition?: 'Good' | 'Damaged') => {
    const req = requests.find(r => r.id === requestId);
    setRequests(prev => prev.map(r => r.id === requestId ? { ...r, status, ...(returnCondition && { returnCondition }) } : r));

    try {
      const updateData: any = { status };
      if (returnCondition) updateData.returnCondition = returnCondition;
      await updateDoc(doc(db, 'requests', requestId), updateData);

      if (req) {
        const items = req.items && req.items.length > 0 
          ? req.items 
          : [{ equipmentId: req.equipmentId || '', quantity: req.quantity || 0 }];
          
        for (const item of items) {
          const targetEq = equipment.find(e => e.id === item.equipmentId);
          if (targetEq) {
            if (status === 'approved') {
              const newBorrowed = (targetEq.borrowed || 0) + item.quantity;
              const currentTotal = getEquipmentTotal(targetEq);
              const newAvail = Math.max(0, currentTotal - (targetEq.inRepair || 0) - newBorrowed);
              setEquipment(prev => prev.map(e => e.id === targetEq.id ? { ...e, available: newAvail, borrowed: newBorrowed } : e));
              await updateDoc(doc(db, 'equipment', targetEq.id), {
                available: newAvail,
                borrowed: newBorrowed
              });
            } else if (status === 'returned') {
              const effectiveCondition = returnCondition || req.returnCondition;
              const isDamaged = effectiveCondition === 'Damaged';
              const newBorrowed = Math.max(0, (targetEq.borrowed || 0) - item.quantity);
              const newDamaged = isDamaged ? (targetEq.damaged || 0) + item.quantity : (targetEq.damaged || 0);

              const currentRegistered = targetEq.registeredTotal !== undefined
                ? Math.max(0, targetEq.registeredTotal)
                : Math.max(0, (targetEq.total || 0) + (targetEq.damaged || 0));

              // When there is damage, it is subtracted from the total units:
              const newTotal = computeTotalUnits(currentRegistered, newDamaged);
              const newAvail = Math.max(0, newTotal - (targetEq.inRepair || 0) - newBorrowed);

              setEquipment(prev => prev.map(e => e.id === targetEq.id ? {
                ...e,
                registeredTotal: currentRegistered,
                total: newTotal,
                available: newAvail,
                borrowed: newBorrowed,
                damaged: newDamaged
              } : e));

              await updateDoc(doc(db, 'equipment', targetEq.id), {
                registeredTotal: currentRegistered,
                total: newTotal,
                available: newAvail,
                borrowed: newBorrowed,
                damaged: newDamaged
              });
            }
          }
        }
      }
    } catch (err) {
      console.error('Failed to update request status in Firestore:', err);
    }
  };

  const deleteUser = async (userId: string) => {
    if (userId === 'admin') return;
    setUsers(prev => prev.filter(u => u.id !== userId));
    try {
      await deleteDoc(doc(db, 'users', userId));
    } catch (err) {
      console.error('Failed to delete user from Firestore:', err);
    }
  };

  const clearAllUsers = async () => {
    try {
      const userSnapshot = await getDocs(collection(db, 'users'));
      const batch = writeBatch(db);
      userSnapshot.forEach((d) => {
        if (d.id !== 'admin') {
          batch.delete(d.ref);
        }
      });
      await batch.commit();
      setUsers(initialUsers.filter(u => u.id === 'admin'));
    } catch (err) {
      console.error('Failed to clear users from Firestore:', err);
    }
  };

  const deleteRequest = async (requestId: string) => {
    const targetReq = requests.find(r => r.id === requestId);
    if (targetReq && (targetReq.status === 'approved' || targetReq.status === 'overdue' || targetReq.status === 'return_pending')) {
      const items = targetReq.items && targetReq.items.length > 0 
        ? targetReq.items 
        : [{ equipmentId: targetReq.equipmentId || '', quantity: targetReq.quantity || 0 }];
      for (const item of items) {
        const eq = equipment.find(e => e.id === item.equipmentId);
        if (eq) {
          const newBorrowed = Math.max(0, (eq.borrowed || 0) - item.quantity);
          const newAvail = computeAvailableUnits(eq.total, eq.damaged, eq.inRepair, newBorrowed);
          setEquipment(prev => prev.map(e => e.id === eq.id ? { ...e, borrowed: newBorrowed, available: newAvail } : e));
          try {
            await updateDoc(doc(db, 'equipment', eq.id), {
              borrowed: newBorrowed,
              available: newAvail
            });
          } catch (err) {
            console.error('Failed to restore equipment on request deletion:', err);
          }
        }
      }
    }
    setRequests(prev => prev.filter(r => r.id !== requestId));
    try {
      await deleteDoc(doc(db, 'requests', requestId));
    } catch (err) {
      console.error('Failed to delete request from Firestore:', err);
    }
  };

  const clearAllRequests = async () => {
    try {
      const reqSnapshot = await getDocs(collection(db, 'requests'));
      const batch = writeBatch(db);
      reqSnapshot.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      setRequests([]);

      // Reset equipment borrowed counts
      const eqSnapshot = await getDocs(collection(db, 'equipment'));
      const eqBatch = writeBatch(db);
      eqSnapshot.forEach((d) => {
        const eqData = d.data() as Equipment;
        const available = eqData.total - (eqData.inRepair || 0) - (eqData.damaged || 0);
        eqBatch.update(d.ref, { borrowed: 0, available: Math.max(0, available) });
      });
      await eqBatch.commit();

      setEquipment(prev => prev.map(eq => ({
        ...eq,
        borrowed: 0,
        available: Math.max(0, eq.total - (eq.inRepair || 0) - (eq.damaged || 0))
      })));
    } catch (err) {
      console.error('Failed to clear all requests from Firestore:', err);
    }
  };

  const clearActiveBorrowers = async () => {
    try {
      const activeReqs = requests.filter(r => r.status === 'approved' || r.status === 'overdue' || r.status === 'return_pending');
      const batch = writeBatch(db);
      activeReqs.forEach(r => batch.delete(doc(db, 'requests', r.id)));
      await batch.commit();
      setRequests(prev => prev.filter(r => !(r.status === 'approved' || r.status === 'overdue' || r.status === 'return_pending')));

      // Reset equipment borrowed counts
      const eqSnapshot = await getDocs(collection(db, 'equipment'));
      const eqBatch = writeBatch(db);
      eqSnapshot.forEach((d) => {
        const eqData = d.data() as Equipment;
        const available = eqData.total - (eqData.inRepair || 0) - (eqData.damaged || 0);
        eqBatch.update(d.ref, { borrowed: 0, available: Math.max(0, available) });
      });
      await eqBatch.commit();

      setEquipment(prev => prev.map(eq => ({
        ...eq,
        borrowed: 0,
        available: Math.max(0, eq.total - (eq.inRepair || 0) - (eq.damaged || 0))
      })));
    } catch (err) {
      console.error('Failed to clear active borrowers from Firestore:', err);
    }
  };

  const addArrivalRecord = async (record: ArrivalRecord) => {
    const cleanRecord = stripUndefined(record);
    setArrivalRecords(prev => [cleanRecord, ...prev]);
    try {
      await setDoc(doc(db, 'arrivals', cleanRecord.id), cleanRecord);
    } catch (err) {
      console.error('Failed to save arrival record to Firestore:', err);
    }
  };

  const deleteArrivalRecord = async (recordId: string) => {
    setArrivalRecords(prev => prev.filter(a => a.id !== recordId));
    try {
      await deleteDoc(doc(db, 'arrivals', recordId));
    } catch (err) {
      console.error('Failed to delete arrival record from Firestore:', err);
    }
  };

  const clearArrivalRecords = async () => {
    try {
      const arrivalSnapshot = await getDocs(collection(db, 'arrivals'));
      const batch = writeBatch(db);
      arrivalSnapshot.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      setArrivalRecords([]);
    } catch (err) {
      console.error('Failed to clear arrival records from Firestore:', err);
    }
  };

  const clearData = async () => {
    try {
      console.log('Clearing all records...');
      // 1. Clear Requests & Active Borrowers
      const reqSnapshot = await getDocs(collection(db, 'requests'));
      const reqBatch = writeBatch(db);
      reqSnapshot.forEach((d) => reqBatch.delete(d.ref));
      await reqBatch.commit();
      setRequests([]);

      // 2. Clear Users (except admin)
      const userSnapshot = await getDocs(collection(db, 'users'));
      const userBatch = writeBatch(db);
      userSnapshot.forEach((d) => {
        if (d.id !== 'admin') {
          userBatch.delete(d.ref);
        }
      });
      await userBatch.commit();
      setUsers(initialUsers.filter(u => u.id === 'admin'));

      // 3. Reset Equipment borrowed counts
      const eqSnapshot = await getDocs(collection(db, 'equipment'));
      const eqBatch = writeBatch(db);
      eqSnapshot.forEach((d) => {
        const eqData = d.data() as Equipment;
        const available = eqData.total - (eqData.inRepair || 0) - (eqData.damaged || 0);
        eqBatch.update(d.ref, { borrowed: 0, available: Math.max(0, available) });
      });
      await eqBatch.commit();
      
      setEquipment(prev => prev.map(eq => ({
        ...eq,
        borrowed: 0,
        available: Math.max(0, eq.total - (eq.inRepair || 0) - (eq.damaged || 0))
      })));

      // 4. Clear Arrivals Records
      const arrSnapshot = await getDocs(collection(db, 'arrivals'));
      const arrBatch = writeBatch(db);
      arrSnapshot.forEach((d) => arrBatch.delete(d.ref));
      await arrBatch.commit();
      setArrivalRecords([]);

      localStorage.removeItem('csu_seeded_users');
      localStorage.removeItem('csu_seeded_requests');
      return true;
    } catch (err) {
      console.error('Failed to clear data:', err);
      return false;
    }
  };

  return (
    <AppContext.Provider value={{
      currentView, setView,
      currentUser, login, logout,
      users, registerUser, updateUserStatus, updateUserDetails, deleteUser, clearAllUsers,
      equipment, addEquipment, updateEquipment, updateEquipmentCondition, deleteEquipment,
      requests, submitBorrowRequest, updateRequestStatus, deleteRequest, clearAllRequests, clearActiveBorrowers,
      arrivalRecords, addArrivalRecord, deleteArrivalRecord, clearArrivalRecords,
      sportCategories, customCategories, addCustomCategory, removeCustomCategory,
      clearData,
      theme, toggleTheme,
      isSyncing
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useAppContext must be used within an AppProvider');
  return context;
};
