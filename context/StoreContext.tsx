
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { User, Branch, Product, Stock, TransferRequest, UserRole, RequestStatus, ShortageReport, Notification, InventoryAuditStatus } from '../types';

// --- Initial Data (Seeds) - Fallback only ---
const INITIAL_BRANCHES: Branch[] = Array.from({ length: 5 }, (_, i) => ({
  id: `b-${i + 1}`,
  name: `فرع الطيبي ${i + 1} - ${['المعادي', 'مدينة نصر', 'التجمع', 'المهندسين', 'الدقي'][i]}`,
  location: { lat: 30.0 + (Math.random() * 0.1), lng: 31.2 + (Math.random() * 0.1) },
  address: `شارع ${i * 10 + 5}، القاهرة`
}));

const INITIAL_PRODUCTS: Product[] = [
  { code: '1001', name: 'Panadol Extra', barcode: '622112233', isFridge: false },
  { code: '1002', name: 'Augmentin 1g', barcode: '622445566', isFridge: false },
  { code: '1003', name: 'Cataflam 50mg', barcode: '622778899', isFridge: false },
  { code: '1004', name: 'Insulin Lantus', barcode: '622001122', isFridge: true }, // Fridge Item Example
  { code: '1005', name: 'Antinal', barcode: '622334455', isFridge: false },
];

const INITIAL_STOCK: Stock[] = [];
INITIAL_BRANCHES.forEach(branch => {
  INITIAL_PRODUCTS.forEach(prod => {
    if (Math.random() > 0.2) { 
      INITIAL_STOCK.push({
        branchId: branch.id,
        productCode: prod.code,
        quantity: Math.floor(Math.random() * 50) + 5
      });
    }
  });
});

const INITIAL_USERS: User[] = [
  { id: 'admin', username: 'admin', name: 'مدير النظام', role: UserRole.ADMIN },
  { id: 'dist', username: 'dist', name: 'مسئول التوزيع', role: UserRole.DISTRIBUTION },
  { id: 'driver1', username: 'driver1', name: 'مصطفي سائق', role: UserRole.DELIVERY },
  { id: 'inv', username: 'inventory', name: 'مسئول الجرد', role: UserRole.INVENTORY_MANAGER },
  { id: 'shortage', username: 'shortage', name: 'مسئول النواقص', role: UserRole.SHORTAGE_MANAGER },
  ...INITIAL_BRANCHES.map(b => ({
    id: `user-${b.id}`,
    username: `user-${b.id}`,
    name: `صيدلي ${b.name}`,
    role: UserRole.BRANCH_MANAGER,
    branchId: b.id
  }))
];

// --- Helper: Calculate Distance ---
const getDistance = (loc1: {lat: number, lng: number}, loc2: {lat: number, lng: number}) => {
  if (!loc1 || !loc2) return 999999;
  const R = 6371e3; // metres
  const φ1 = loc1.lat * Math.PI/180;
  const φ2 = loc2.lat * Math.PI/180;
  const Δφ = (loc2.lat-loc1.lat) * Math.PI/180;
  const Δλ = (loc2.lng-loc1.lng) * Math.PI/180;
  const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ/2) * Math.sin(Δλ/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

// --- Helper: Local Storage ---
const loadFromStorage = <T,>(key: string, initialValue: T): T => {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : initialValue;
  } catch (error) {
    console.error(`Error loading ${key} from localStorage`, error);
    return initialValue;
  }
};

interface SheetLinks {
    products: string;
    branches: string;
    stock: string;
}

interface StoreContextType {
  currentUser: User | null;
  login: (username: string) => boolean;
  logout: () => void;
  updateUserLocation: (lat: number, lng: number) => void;
  
  // Data Access
  users: User[];
  branches: Branch[];
  products: Product[];
  stocks: Stock[];
  requests: TransferRequest[];
  shortageReports: ShortageReport[];
  
  // Sheet Sync
  sheetLinks: SheetLinks;
  updateSheetLinks: (links: SheetLinks) => void;
  refreshDataFromSheets: (isAuto?: boolean) => Promise<string>;
  lastSyncTime: number | null;
  
  // Notifications
  notifications: Notification[];
  addNotification: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  removeNotification: (id: string) => void;

  // Admin Actions
  addUser: (user: User) => void;
  
  addBranch: (branch: Branch) => void;
  editBranch: (branch: Branch) => void;
  deleteBranch: (branchId: string) => void;

  addProduct: (product: Product) => void;
  editProduct: (product: Product) => void;
  deleteProduct: (productCode: string) => void;

  updateStock: (branchId: string, productCode: string, quantity: number) => void;
  deleteStock: (branchId: string, productCode: string) => void;

  bulkImportProducts: (newProducts: Product[], replace?: boolean) => void;
  bulkImportBranches: (newBranches: Branch[], replace?: boolean) => void;
  bulkImportStock: (newStocks: Stock[], replace?: boolean) => void;

  // Operational Actions
  createRequest: (requesterBranchId: string, productCode: string, quantity: number) => void;
  createBulkRequest: (requesterBranchId: string, items: {productCode: string, quantity: number}[]) => void;
  updateRequestQuantity: (requestId: string, newQuantity: number) => void; // NEW
  approveRequest: (requestId: string, issueNumber: string, issuedQuantity: number) => void;
  rejectRequest: (requestId: string, reason: string) => void;
  cancelRequest: (requestId: string) => void;
  deleteRequest: (requestId: string) => void;
  assignDriver: (requestId: string, driverId: string) => void;
  confirmPickup: (requestId: string) => void; 
  completeDelivery: (requestId: string) => void;
  confirmReception: (requestId: string, receiptNumber: string) => void;
  
  // Shortage Actions
  reportShortage: (requesterBranchId: string, productCode: string, quantity: number) => void;
  resolveShortage: (reportId: string, providedQuantity: number) => void;
  archiveShortageNotification: (reportId: string) => void;

  // Inventory Audit Action
  resolveDiscrepancy: (requestId: string, status: InventoryAuditStatus, note: string) => void;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  
  // Dynamic State with Persistence
  const [users, setUsers] = useState<User[]>(() => loadFromStorage('tay_users', INITIAL_USERS));
  const [branches, setBranches] = useState<Branch[]>(() => loadFromStorage('tay_branches', INITIAL_BRANCHES));
  const [products, setProducts] = useState<Product[]>(() => loadFromStorage('tay_products', INITIAL_PRODUCTS));
  const [stocks, setStocks] = useState<Stock[]>(() => loadFromStorage('tay_stocks', INITIAL_STOCK));
  const [requests, setRequests] = useState<TransferRequest[]>(() => loadFromStorage('tay_requests', []));
  const [shortageReports, setShortageReports] = useState<ShortageReport[]>(() => loadFromStorage('tay_shortages', []));
  
  // Sheet Links & Sync State
  const [sheetLinks, setSheetLinks] = useState<SheetLinks>(() => loadFromStorage('tay_sheet_links', { products: '', branches: '', stock: '' }));
  const [lastSyncTime, setLastSyncTime] = useState<number | null>(() => loadFromStorage('tay_last_sync', null));

  // Notifications State
  const [notifications, setNotifications] = useState<Notification[]>([]);
  
  // Ref to track previous requests for change detection
  const prevRequestsRef = useRef<TransferRequest[]>(requests);

  // Persistence Effects
  useEffect(() => { localStorage.setItem('tay_users', JSON.stringify(users)); }, [users]);
  useEffect(() => { localStorage.setItem('tay_branches', JSON.stringify(branches)); }, [branches]);
  useEffect(() => { localStorage.setItem('tay_products', JSON.stringify(products)); }, [products]);
  useEffect(() => { localStorage.setItem('tay_stocks', JSON.stringify(stocks)); }, [stocks]);
  useEffect(() => { localStorage.setItem('tay_requests', JSON.stringify(requests)); }, [requests]);
  useEffect(() => { localStorage.setItem('tay_shortages', JSON.stringify(shortageReports)); }, [shortageReports]);
  useEffect(() => { localStorage.setItem('tay_sheet_links', JSON.stringify(sheetLinks)); }, [sheetLinks]);
  useEffect(() => { localStorage.setItem('tay_last_sync', JSON.stringify(lastSyncTime)); }, [lastSyncTime]);


  // --- AUTO SYNC ON LOAD ---
  useEffect(() => {
      // If we have links, try to sync on app mount
      if (sheetLinks.products || sheetLinks.branches || sheetLinks.stock) {
          console.log("Auto-syncing data from sheets...");
          refreshDataFromSheets(true).then(msg => {
              console.log("Auto-sync result:", msg);
          });
      }
  }, []);

  // --- SHEET FETCHING LOGIC ---
  const fetchAndParseCSV = async (url: string) => {
      try {
          const response = await fetch(url);
          if (!response.ok) throw new Error('Network response was not ok');
          const text = await response.text();
          const rows = text.split('\n').map(r => r.trim()).filter(r => r);
          if (rows.length < 2) return [];
          return rows.slice(1).map(row => row.split(',').map(c => c.trim()));
      } catch (error) {
          console.error(`Failed to fetch CSV from ${url}`, error);
          return [];
      }
  };

  const updateSheetLinks = (links: SheetLinks) => {
      setSheetLinks(links);
  };

  const refreshDataFromSheets = async (isAuto = false): Promise<string> => {
      let msg = "";
      let hasUpdates = false;

      // 1. Fetch Products
      if (sheetLinks.products) {
          const rows = await fetchAndParseCSV(sheetLinks.products);
          if (rows.length > 0) {
              const newProducts: Product[] = [];
              rows.forEach(cols => {
                  if (cols.length >= 2) {
                      newProducts.push({
                          code: cols[0],
                          name: cols[1],
                          barcode: cols[2] || cols[0],
                          isFridge: cols[3] ? (cols[3].toLowerCase() === 'true' || cols[3] === '1') : false
                      });
                  }
              });
              // Replace products logic
              setProducts(newProducts);
              hasUpdates = true;
              msg += `تم تحديث ${newProducts.length} صنف. `;
          }
      }

      // 2. Fetch Branches
      if (sheetLinks.branches) {
          const rows = await fetchAndParseCSV(sheetLinks.branches);
          if (rows.length > 0) {
              const newBranches: Branch[] = [];
              rows.forEach((cols, i) => {
                  if (cols.length >= 3) {
                      newBranches.push({
                          id: cols[0] || `b-${Date.now()}-${i}`,
                          name: cols[1],
                          address: cols[2],
                          location: {
                              lat: parseFloat(cols[3]) || 30.0,
                              lng: parseFloat(cols[4]) || 31.0
                          }
                      });
                  }
              });
              setBranches(newBranches);
              // Update managers based on new branches
              const newManagers = newBranches.map(b => ({
                id: `user-${b.id}`,
                username: `user-${b.id}`,
                name: `مدير ${b.name}`,
                role: UserRole.BRANCH_MANAGER,
                branchId: b.id
             }));
             setUsers(prev => {
                 const others = prev.filter(u => u.role !== UserRole.BRANCH_MANAGER);
                 return [...others, ...newManagers];
             });
             hasUpdates = true;
             msg += `تم تحديث ${newBranches.length} فرع. `;
          }
      }

      // 3. Fetch Stock
      if (sheetLinks.stock) {
          const rows = await fetchAndParseCSV(sheetLinks.stock);
          if (rows.length > 0) {
              const newStocks: Stock[] = [];
              rows.forEach(cols => {
                  if (cols.length >= 3) {
                      newStocks.push({
                          branchId: cols[0],
                          productCode: cols[1],
                          quantity: parseInt(cols[2]) || 0
                      });
                  }
              });
              setStocks(newStocks);
              hasUpdates = true;
              msg += `تم تحديث الأرصدة (${newStocks.length} سجل).`;
          }
      }

      if (hasUpdates) {
          setLastSyncTime(Date.now());
          if(!isAuto) addNotification('تم تحديث البيانات من Google Sheets بنجاح', 'success');
          return msg || "تم التحديث بنجاح";
      } else {
          if(!isAuto) addNotification('لم يتم العثور على بيانات جديدة أو الروابط غير صحيحة', 'warning');
          return "فشل التحديث أو الروابط فارغة";
      }
  };


  // --- Notification System ---
  const addNotification = (message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    const id = Date.now().toString() + Math.random().toString();
    setNotifications(prev => [...prev, { id, message, type, timestamp: Date.now() }]);
    setTimeout(() => {
        setNotifications(prev => prev.filter(n => n.id !== id));
    }, 5000);
  };

  const removeNotification = (id: string) => {
      setNotifications(prev => prev.filter(n => n.id !== id));
  };

  // --- Change Detection for Notifications ---
  useEffect(() => {
    if (!currentUser) return;
    requests.forEach(newReq => {
        const oldReq = prevRequestsRef.current.find(r => r.id === newReq.id);
        const productName = products.find(p => p.code === newReq.productCode)?.name || newReq.productCode;
        if (!oldReq) {
            if (currentUser.branchId === newReq.targetBranchId && newReq.status === RequestStatus.PENDING) {
                addNotification(`طلب وارد جديد: ${productName} (الكمية: ${newReq.quantity})`, 'info');
                const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
                audio.volume = 0.5;
                audio.play().catch(e => console.log('Audio play failed', e));
            }
        } else if (oldReq.status !== newReq.status) {
            if (currentUser.branchId === newReq.requesterBranchId) {
                if (newReq.status === RequestStatus.APPROVED) {
                    addNotification(`تمت الموافقة على طلبك: ${productName}`, 'success');
                } else if (newReq.status === RequestStatus.REJECTED) {
                    addNotification(`تم رفض طلبك: ${productName}`, 'error');
                } else if (newReq.status === RequestStatus.DELIVERED) {
                    addNotification(`وصل طلبك: ${productName} - يرجى تأكيد الاستلام`, 'success');
                } else if (newReq.status === RequestStatus.DISTRIBUTION) {
                    addNotification(`طلبك (${productName}) جاهز للتوزيع`, 'info');
                }
            }
            if (currentUser.role === UserRole.DELIVERY && newReq.driverId === currentUser.id && newReq.status === RequestStatus.ASSIGNED) {
                addNotification(`تم إسناد مهمة جديدة لك: توصيل ${productName}`, 'warning');
            }
        }
    });
    prevRequestsRef.current = requests;
  }, [requests, currentUser, products]);

  // --- Helper: Get Effective Stock ---
  // UPDATED: Now simple getter because stock is physically deducted on request creation (Reservation)
  const getEffectiveStock = useCallback((branchId: string, productCode: string) => {
      const stockItem = stocks.find(s => s.branchId === branchId && s.productCode === productCode);
      return stockItem ? stockItem.quantity : 0;
  }, [stocks]);

  // --- Helper: Check for Existing Active Request ---
  const hasActiveRequest = useCallback((requesterId: string, targetId: string, productCode: string) => {
      return requests.some(r => 
          r.requesterBranchId === requesterId &&
          r.targetBranchId === targetId &&
          r.productCode === productCode &&
          // Check for active statuses where we shouldn't ask again
          (r.status === RequestStatus.PENDING || 
           r.status === RequestStatus.APPROVED || 
           r.status === RequestStatus.DISTRIBUTION || 
           r.status === RequestStatus.ASSIGNED ||
           r.status === RequestStatus.PICKED_UP)
      );
  }, [requests]);

  // --- Auto-Assignment Logic ---
  const findNextBranch = useCallback((requesterId: string, productCode: string, quantity: number, triedBranches: string[]) => {
    const requester = branches.find(b => b.id === requesterId);
    if (!requester) return null;

    const validBranches = branches.filter(b => 
      b.id !== requesterId && 
      !triedBranches.includes(b.id) &&
      !hasActiveRequest(requesterId, b.id, productCode) && // Prevent duplicate
      getEffectiveStock(b.id, productCode) >= quantity
    );

    if (validBranches.length === 0) return null;

    validBranches.sort((a, b) => {
      const distA = getDistance(requester.location, a.location);
      const distB = getDistance(requester.location, b.location);
      return distA - distB;
    });

    return validBranches[0];
  }, [branches, getEffectiveStock, hasActiveRequest]);

  // --- Helper: Auto Split Logic (New) ---
  const autoSplitRequest = (requesterId: string, productCode: string, neededQty: number, pastAttempts: string[]) => {
      const requester = branches.find(b => b.id === requesterId);
      const candidates = branches
          .filter(b => 
            b.id !== requesterId && 
            !pastAttempts.includes(b.id) && 
            !hasActiveRequest(requesterId, b.id, productCode) // Prevent duplicate
          )
          .map(b => {
               const stock = getEffectiveStock(b.id, productCode);
               const dist = requester ? getDistance(requester.location, b.location) : 0;
               return { branch: b, stock, dist };
          })
          .filter(c => c.stock > 0)
          .sort((a,b) => a.dist - b.dist);

      const total = candidates.reduce((acc, c) => acc + c.stock, 0);
      
      // We return a list of requests to be created, not executing them here to handle state atomically
      const createdRequests: TransferRequest[] = [];
      const stockUpdates: {branchId: string, productCode: string, delta: number}[] = [];

      if (total >= neededQty) {
          let rem = neededQty;
          for (const cand of candidates) {
              if (rem <= 0) break;
              const qty = Math.min(rem, cand.stock);
              const newReq: TransferRequest = {
                   id: `req-${Date.now()}-${Math.random().toString(36).substr(2,5)}`,
                   requesterBranchId: requesterId,
                   targetBranchId: cand.branch.id,
                   productCode: productCode,
                   quantity: qty,
                   status: RequestStatus.PENDING,
                   createdAt: Date.now(),
                   expiresAt: Date.now() + 30 * 60 * 1000,
                   attemptedBranchIds: [...pastAttempts, cand.branch.id]
              };
              createdRequests.push(newReq);
              stockUpdates.push({ branchId: cand.branch.id, productCode: productCode, delta: -qty }); // Reserve stock
              rem -= qty;
          }
          return { count: createdRequests.length, requests: createdRequests, stockUpdates };
      }
      return { count: 0, requests: [], stockUpdates: [] };
  };

  const reportShortage = (requesterBranchId: string, productCode: string, quantity: number) => {
    const newReport: ShortageReport = {
        id: `short-${Date.now()}`,
        requesterBranchId,
        productCode,
        requestedQuantity: quantity,
        createdAt: Date.now(),
        status: 'OPEN'
    };
    setShortageReports(prev => [...prev, newReport]);
    addNotification(`تم إرسال بلاغ "نقص عام" لمسئول النواقص بنجاح.`, 'warning');
  };

  // --- Bulk Request (Atomically handles State and Stock) ---
  const createBulkRequest = (requesterBranchId: string, items: {productCode: string, quantity: number}[]) => {
    
    // We will prepare all mutations and apply them at once
    let newRequestsBatch: TransferRequest[] = [];
    let updatedRequestsBatch: TransferRequest[] = [...requests]; // Clone existing
    let stockUpdates: {branchId: string, productCode: string, delta: number}[] = [];
    
    // Items that need to be searched for (not merged)
    let searchItems: {productCode: string, quantity: number}[] = [];

    // Phase 1: Duplicate Detection & Merging Logic
    // Using a promise-based approach here isn't ideal for window.confirm inside loop.
    // We will iterate and handle confirming synchronously
    
    for (const item of items) {
        const prodName = products.find(p => p.code === item.productCode)?.name || item.productCode;
        
        // Check for existing pending request
        const existingReqIndex = updatedRequestsBatch.findIndex(r => 
            r.requesterBranchId === requesterBranchId &&
            r.productCode === item.productCode &&
            r.status === RequestStatus.PENDING
        );

        let merged = false;

        if (existingReqIndex !== -1) {
            if (window.confirm(`لقد قمت بطلب هذا الصنف "${prodName}" مسبقاً، هل تريد إضافة طلب آخر؟`)) {
                // Yes, merge
                const existingReq = updatedRequestsBatch[existingReqIndex];
                const capacity = getEffectiveStock(existingReq.targetBranchId, item.productCode);
                
                if (capacity >= item.quantity) {
                    // Full Merge
                    updatedRequestsBatch[existingReqIndex] = {
                        ...existingReq,
                        quantity: existingReq.quantity + item.quantity,
                        updatedAt: Date.now()
                    };
                    stockUpdates.push({ branchId: existingReq.targetBranchId, productCode: item.productCode, delta: -item.quantity });
                    addNotification(`تم دمج الكمية للصنف ${prodName} مع الطلب الحالي.`, 'success');
                    merged = true;
                } else if (capacity > 0) {
                    // Partial Merge
                    updatedRequestsBatch[existingReqIndex] = {
                        ...existingReq,
                        quantity: existingReq.quantity + capacity,
                        updatedAt: Date.now()
                    };
                    stockUpdates.push({ branchId: existingReq.targetBranchId, productCode: item.productCode, delta: -capacity });
                    item.quantity -= capacity; // Remainder continues to search
                    addNotification(`تم دمج ${capacity} من ${prodName}. جاري البحث عن فرع للباقي.`, 'info');
                } else {
                    addNotification(`الفرع الحالي ممتلئ للصنف ${prodName}. سيتم البحث عن فرع آخر.`, 'warning');
                }
            } else {
                // No, do not merge. Treat as new item.
                // The search logic below will naturally exclude the branch with existing request
            }
        }
        
        if (!merged) {
            searchItems.push(item);
        }
    }

    // Phase 2: Find branches for searchItems
    const requester = branches.find(b => b.id === requesterBranchId);
    
    if (requester && searchItems.length > 0) {
        // Try Single Branch Fulfillment
        const candidates = branches.filter(b => {
            if (b.id === requesterBranchId) return false;
            return searchItems.every(item => {
                if (hasActiveRequest(requesterBranchId, b.id, item.productCode)) return false;
                return getEffectiveStock(b.id, item.productCode) >= item.quantity;
            });
        });

        if (candidates.length > 0) {
            // Found a single branch
            candidates.sort((a, b) => getDistance(requester.location, a.location) - getDistance(requester.location, b.location));
            const targetBranch = candidates[0];

            searchItems.forEach(item => {
                newRequestsBatch.push({
                    id: `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                    requesterBranchId,
                    targetBranchId: targetBranch.id,
                    productCode: item.productCode,
                    quantity: item.quantity,
                    status: RequestStatus.PENDING,
                    createdAt: Date.now(),
                    expiresAt: Date.now() + 30 * 60 * 1000,
                    attemptedBranchIds: [targetBranch.id]
                });
                stockUpdates.push({ branchId: targetBranch.id, productCode: item.productCode, delta: -item.quantity });
            });
            addNotification(`تم توجيه الطلبات إلى: ${targetBranch.name}`, 'success');

        } else {
            // Fallback: Split or Individual
             const proceed = searchItems.length > 1 
                ? window.confirm("تنبيه: لا يوجد فرع واحد يمتلك *كل* الأصناف المتبقية مجتمعة.\nسيتم توجيه كل صنف لأقرب فرع متوفر.\nهل تريد المتابعة؟")
                : true;

             if (proceed) {
                 searchItems.forEach(item => {
                    const prodName = products.find(p => p.code === item.productCode)?.name || item.productCode;
                    // Find Single Best
                    const singleTarget = findNextBranch(requesterBranchId, item.productCode, item.quantity, []);
                    
                    if (singleTarget) {
                        newRequestsBatch.push({
                            id: `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                            requesterBranchId,
                            targetBranchId: singleTarget.id,
                            productCode: item.productCode,
                            quantity: item.quantity,
                            status: RequestStatus.PENDING,
                            createdAt: Date.now(),
                            expiresAt: Date.now() + 30 * 60 * 1000,
                            attemptedBranchIds: [singleTarget.id]
                         });
                         stockUpdates.push({ branchId: singleTarget.id, productCode: item.productCode, delta: -item.quantity });
                         addNotification(`تم طلب ${prodName} من ${singleTarget.name}`, 'success');
                    } else {
                        // Split
                        const splitResult = autoSplitRequest(requesterBranchId, item.productCode, item.quantity, []);
                        if (splitResult.count > 0) {
                             newRequestsBatch.push(...splitResult.requests);
                             stockUpdates.push(...splitResult.stockUpdates);
                             addNotification(`تم تقسيم طلب ${prodName} على ${splitResult.count} فروع.`, 'warning');
                        } else {
                             // Shortage
                             if(window.confirm(`الصنف "${prodName}" غير متوفر (باقي الكمية: ${item.quantity}).\nهل تريد إبلاغ مسئول النواقص؟`)) {
                                 reportShortage(requesterBranchId, item.productCode, item.quantity);
                             }
                        }
                    }
                 });
             }
        }
    }

    // Phase 3: COMMIT ALL CHANGES
    setRequests([...updatedRequestsBatch, ...newRequestsBatch]);
    
    // Apply Stock Deductions
    setStocks(prev => {
        let nextStocks = [...prev];
        stockUpdates.forEach(update => {
             const idx = nextStocks.findIndex(s => s.branchId === update.branchId && s.productCode === update.productCode);
             if (idx !== -1) {
                 nextStocks[idx] = { ...nextStocks[idx], quantity: Math.max(0, nextStocks[idx].quantity + update.delta) };
             }
        });
        return nextStocks;
    });
  };

  // Wrapper for Single Item requests
  const createRequest = (requesterBranchId: string, productCode: string, quantity: number) => {
      createBulkRequest(requesterBranchId, [{productCode, quantity}]);
  };

  // --- New Function: Update Request Quantity (Editing) ---
  const updateRequestQuantity = (requestId: string, newQuantity: number) => {
    const req = requests.find(r => r.id === requestId);
    if (!req) return;
    if (req.status !== RequestStatus.PENDING) {
        addNotification("لا يمكن تعديل الطلب، حالته ليست معلقة.", "error");
        return;
    }
    if (newQuantity <= 0) {
        addNotification("الكمية يجب أن تكون أكبر من 0.", "error");
        return;
    }

    const delta = newQuantity - req.quantity;
    
    if (delta === 0) return;

    // Check Stock Capacity for Increase
    if (delta > 0) {
        const availableStock = getEffectiveStock(req.targetBranchId, req.productCode);
        if (availableStock < delta) {
            addNotification(`عفواً، لا يوجد رصيد كافٍ في الفرع المستهدف لزيادة الكمية. (المتاح: ${availableStock})`, "error");
            return;
        }
    }

    // Apply Changes
    setRequests(prev => prev.map(r => 
        r.id === requestId 
        ? { ...r, quantity: newQuantity, updatedAt: Date.now() } 
        : r
    ));

    // Adjust Stock (Reservation)
    setStocks(prev => prev.map(s => 
        (s.branchId === req.targetBranchId && s.productCode === req.productCode)
        ? { ...s, quantity: Math.max(0, s.quantity - delta) }
        : s
    ));

    addNotification("تم تعديل كمية الطلب بنجاح", "success");
  };

  // NEW: Update User Location (GPS)
  const updateUserLocation = (lat: number, lng: number) => {
    if (currentUser) {
        setUsers(prev => prev.map(u => 
            u.id === currentUser.id 
            ? { ...u, lastLocation: { lat, lng, timestamp: Date.now() } }
            : u
        ));
    }
  };

  const approveRequest = (requestId: string, issueNumber: string, issuedQuantity: number) => {
    const req = requests.find(r => r.id === requestId);
    if (!req) return;

    const deficit = req.quantity - issuedQuantity;

    setRequests(prev => prev.map(r => 
      r.id === requestId 
        ? { 
            ...r, 
            status: RequestStatus.DISTRIBUTION, 
            issueNumber, 
            issuedQuantity, 
            updatedAt: Date.now(),
            // Set Inventory Audit to PENDING if there is a deficit
            inventoryStatus: deficit > 0 ? InventoryAuditStatus.PENDING : undefined 
          } 
        : r
    ));
    addNotification('تم قبول الطلب وتسجيل الصرف', 'success');
    
    // Stock Logic:
    // Quantity was ALREADY deducted at creation.
    // If issuedQuantity < req.quantity, we need to RETURN the difference to stock.
    if (deficit > 0) {
        setStocks(prev => prev.map(s => {
            if (s.branchId === req.targetBranchId && s.productCode === req.productCode) {
                // Return unused reserved stock
                return { ...s, quantity: s.quantity + deficit };
            }
            return s;
        }));

        // Handle remainder logic (New Request)
        const pastAttempts = req.attemptedBranchIds || [];
        
        // 1. Try to find a SINGLE branch for remainder
        const nextBranch = findNextBranch(req.requesterBranchId, req.productCode, deficit, pastAttempts);

        if (nextBranch) {
            const newRequest: TransferRequest = {
                id: `req-${Date.now()}-rem`,
                requesterBranchId: req.requesterBranchId,
                targetBranchId: nextBranch.id,
                productCode: req.productCode,
                quantity: deficit,
                status: RequestStatus.PENDING,
                createdAt: Date.now(),
                expiresAt: Date.now() + 30 * 60 * 1000,
                attemptedBranchIds: [...pastAttempts, nextBranch.id]
            };
            setRequests(prev => [...prev, newRequest]);
            
            // Deduct from NEW branch
            setStocks(prev => prev.map(s => 
                (s.branchId === nextBranch.id && s.productCode === req.productCode) 
                ? { ...s, quantity: Math.max(0, s.quantity - deficit) } 
                : s
            ));
            
            const prodName = products.find(p => p.code === req.productCode)?.name || req.productCode;
            if(window.confirm(`تم صرف كمية جزئية (${issuedQuantity}). تم إنشاء طلب تلقائي جديد بالكمية المتبقية (${deficit}) للفرع التالي: ${nextBranch.name}.\n\nهل تريد إرسال بلاغ "نقص" لمسئول النواقص أيضاً؟`)) {
                reportShortage(req.requesterBranchId, req.productCode, deficit);
            }
        } else {
             // 2. Try to SPLIT remainder
             const splitResult = autoSplitRequest(req.requesterBranchId, req.productCode, deficit, [...pastAttempts, req.targetBranchId]);
             
             if (splitResult.count > 0) {
                 setRequests(prev => [...prev, ...splitResult.requests]);
                 // Apply stock deductions for split requests
                 setStocks(prev => {
                    let nextStocks = [...prev];
                    splitResult.stockUpdates.forEach(update => {
                         const idx = nextStocks.findIndex(s => s.branchId === update.branchId && s.productCode === update.productCode);
                         if (idx !== -1) {
                             nextStocks[idx] = { ...nextStocks[idx], quantity: Math.max(0, nextStocks[idx].quantity + update.delta) };
                         }
                    });
                    return nextStocks;
                 });
                 addNotification(`تم صرف كمية جزئية. الكمية المتبقية (${deficit}) سيتم تقسيمها تلقائياً على ${splitResult.count} فروع لاستكمال الطلب.`, 'warning');
             } else {
                 // 3. Global Shortage
                 const prodName = products.find(p => p.code === req.productCode)?.name || req.productCode;
                 if(window.confirm(`تم صرف كمية جزئية (${issuedQuantity}). الكمية المتبقية (${deficit}) من الصنف "${prodName}" غير متوفرة في الشبكة.\n\nهل تريد إرسال بلاغ "نقص" لمسئول النواقص؟`)) {
                     reportShortage(req.requesterBranchId, req.productCode, deficit);
                 }
             }
        }
    }
  };

  const resolveDiscrepancy = (requestId: string, status: InventoryAuditStatus, note: string) => {
    const req = requests.find(r => r.id === requestId);
    if (!req) return;

    setRequests(prev => prev.map(r => 
        r.id === requestId 
        ? { ...r, inventoryStatus: status, inventoryNote: note } 
        : r
    ));

    if (status === InventoryAuditStatus.CONFIRMED_DEFICIT) {
        // Correct the stock by removing the deficit
        // When request was approved (partially), we returned the deficit to the stock.
        // Now we confirm it is missing, so we must remove it again.
        const deficit = req.quantity - (req.issuedQuantity || 0);
        if (deficit > 0) {
            setStocks(prev => prev.map(s => {
                if (s.branchId === req.targetBranchId && s.productCode === req.productCode) {
                    return { ...s, quantity: Math.max(0, s.quantity - deficit) };
                }
                return s;
            }));
            addNotification("تم تأكيد العجز وخصم الرصيد من الفرع المورد.", "success");
        }
    } else {
        addNotification("تم تسجيل الصنف كموجود (خطأ في الصرف).", "info");
    }
  };

  const rejectRequest = (requestId: string, reason: string) => {
    const req = requests.find(r => r.id === requestId);
    if (!req) return;

    setRequests(prev => prev.map(r => 
        r.id === requestId 
        ? { ...r, status: RequestStatus.REJECTED, rejectionReason: reason, updatedAt: Date.now() } 
        : r
    ));
    addNotification('تم رفض الطلب', 'info');

    // Restore Stock to the rejected branch
    setStocks(prev => prev.map(s => 
        (s.branchId === req.targetBranchId && s.productCode === req.productCode)
        ? { ...s, quantity: s.quantity + req.quantity }
        : s
    ));

    const pastAttempts = req.attemptedBranchIds || [];
    // 1. Try single branch
    const nextBranch = findNextBranch(req.requesterBranchId, req.productCode, req.quantity, pastAttempts);
    if (nextBranch) {
        const newRequest: TransferRequest = {
            id: `req-${Date.now()}-retry`,
            requesterBranchId: req.requesterBranchId,
            targetBranchId: nextBranch.id,
            productCode: req.productCode,
            quantity: req.quantity,
            status: RequestStatus.PENDING,
            createdAt: Date.now(),
            expiresAt: Date.now() + 30 * 60 * 1000,
            attemptedBranchIds: [...pastAttempts, nextBranch.id]
        };
        setRequests(prev => [...prev, newRequest]);
        
        // Deduct from NEW branch
        setStocks(prev => prev.map(s => 
            (s.branchId === nextBranch.id && s.productCode === req.productCode)
            ? { ...s, quantity: Math.max(0, s.quantity - req.quantity) }
            : s
        ));

        addNotification(`جاري توجيه الطلب تلقائياً للفرع التالي: ${nextBranch.name}`, 'info');
    } else {
         // 2. Try Split for Retry
         const splitResult = autoSplitRequest(req.requesterBranchId, req.productCode, req.quantity, [...pastAttempts, req.targetBranchId]);
         
         if (splitResult.count > 0) {
             setRequests(prev => [...prev, ...splitResult.requests]);
             setStocks(prev => {
                let nextStocks = [...prev];
                splitResult.stockUpdates.forEach(update => {
                     const idx = nextStocks.findIndex(s => s.branchId === update.branchId && s.productCode === update.productCode);
                     if (idx !== -1) {
                         nextStocks[idx] = { ...nextStocks[idx], quantity: Math.max(0, nextStocks[idx].quantity + update.delta) };
                     }
                });
                return nextStocks;
             });
             addNotification(`تعذر العثور على فرع بديل واحد. تم تقسيم الطلب المرفوض على ${splitResult.count} فروع.`, 'warning');
         } else {
             const prodName = products.find(p => p.code === req.productCode)?.name || req.productCode;
             if(window.confirm(`تم رفض الطلب ولا يوجد فروع أخرى تملك الرصيد للصنف "${prodName}".\n\nهل تريد إرسال بلاغ "نقص" لمسئول النواقص؟`)) {
                reportShortage(req.requesterBranchId, req.productCode, req.quantity);
             }
         }
    }
  };

  const cancelRequest = (requestId: string) => {
    const req = requests.find(r => r.id === requestId);
    setRequests(prev => prev.map(r => {
      if (r.id === requestId && r.status === RequestStatus.PENDING) {
        return { ...r, status: RequestStatus.CANCELLED, updatedAt: Date.now() };
      }
      return r;
    }));
    
    // Restore stock if it was pending
    if (req && req.status === RequestStatus.PENDING) {
        setStocks(prev => prev.map(s => 
            (s.branchId === req.targetBranchId && s.productCode === req.productCode)
            ? { ...s, quantity: s.quantity + req.quantity }
            : s
        ));
    }
    addNotification('تم إلغاء الطلب', 'info');
  };

  const deleteRequest = (requestId: string) => {
      // Logic: If request was active/pending and we delete it, we should restore stock theoretically.
      // But typically delete is for history. We assume only completed/cancelled are deleted.
      // If a pending request is force deleted, we should restore.
      const req = requests.find(r => r.id === requestId);
      if (req && req.status === RequestStatus.PENDING) {
           setStocks(prev => prev.map(s => 
            (s.branchId === req.targetBranchId && s.productCode === req.productCode)
            ? { ...s, quantity: s.quantity + req.quantity }
            : s
          ));
      }
      setRequests(prev => prev.filter(r => r.id !== requestId));
      addNotification('تم حذف السجل', 'info');
  };

  const assignDriver = (requestId: string, driverId: string) => {
    setRequests(prev => prev.map(r => 
      r.id === requestId 
        ? { ...r, status: RequestStatus.ASSIGNED, driverId, updatedAt: Date.now() } 
        : r
    ));
    addNotification('تم تعيين المندوب بنجاح', 'success');
  };

  const confirmPickup = (requestId: string) => {
    setRequests(prev => prev.map(r => 
      r.id === requestId 
        ? { ...r, status: RequestStatus.PICKED_UP, pickedUpAt: Date.now(), updatedAt: Date.now() } 
        : r
    ));
    addNotification('تم تأكيد استلام الشحنة من الفرع المورد', 'success');
  };

  const completeDelivery = (requestId: string) => {
    setRequests(prev => prev.map(r => 
      r.id === requestId 
        ? { ...r, status: RequestStatus.DELIVERED, deliveredAt: Date.now(), updatedAt: Date.now() } 
        : r
    ));
    addNotification('تم تسجيل التوصيل', 'success');
  };

  const confirmReception = (requestId: string, receiptNumber: string) => {
    const req = requests.find(r => r.id === requestId);
    setRequests(prev => prev.map(r => 
      r.id === requestId 
        ? { ...r, status: RequestStatus.COMPLETED, receiptNumber, updatedAt: Date.now() } 
        : r
    ));
    addNotification('تم تأكيد الاستلام وإضافة الرصيد', 'success');

    if (req) {
        const qtyToAdd = req.issuedQuantity || req.quantity;
         const existingStock = stocks.find(s => s.branchId === req.requesterBranchId && s.productCode === req.productCode);
         if (existingStock) {
            setStocks(prev => prev.map(s => 
                (s.branchId === req.requesterBranchId && s.productCode === req.productCode)
                ? { ...s, quantity: s.quantity + qtyToAdd }
                : s
            ));
         } else {
             setStocks(prev => [...prev, {
                 branchId: req.requesterBranchId,
                 productCode: req.productCode,
                 quantity: qtyToAdd
             }]);
         }
    }
  };

  const resolveShortage = (reportId: string, providedQuantity: number) => {
      setShortageReports(prev => prev.map(rep => 
        rep.id === reportId ? { ...rep, status: 'RESOLVED', resolvedAt: Date.now(), providedQuantity } : rep
      ));
      addNotification('تم تسجيل توفير الصنف وحل المشكلة', 'success');
  };

  const archiveShortageNotification = (reportId: string) => {
      setShortageReports(prev => prev.map(rep => 
        rep.id === reportId ? { ...rep, archivedByRequester: true } : rep
      ));
  };

  // --- Admin Functions ---
  const addProduct = (product: Product) => {
    setProducts(prev => [...prev, product]);
    addNotification('تم إضافة الصنف', 'success');
  };

  const editProduct = (updatedProduct: Product) => {
    setProducts(prev => prev.map(p => p.code === updatedProduct.code ? updatedProduct : p));
    addNotification('تم تحديث الصنف', 'success');
  };

  const deleteProduct = (productCode: string) => {
    setProducts(prev => prev.filter(p => p.code !== productCode));
    setStocks(prev => prev.filter(s => s.productCode !== productCode));
    addNotification('تم حذف الصنف', 'success');
  };

  const addBranch = (branch: Branch) => {
    setBranches(prev => [...prev, branch]);
    const defaultManager: User = {
        id: `user-${branch.id}`,
        username: `user-${branch.id}`,
        name: `مدير ${branch.name}`,
        role: UserRole.BRANCH_MANAGER,
        branchId: branch.id
    };
    setUsers(prev => [...prev, defaultManager]);
    addNotification('تم إضافة الفرع', 'success');
  };

  const editBranch = (updatedBranch: Branch) => {
      setBranches(prev => prev.map(b => b.id === updatedBranch.id ? updatedBranch : b));
      addNotification('تم تحديث الفرع', 'success');
  };

  const deleteBranch = (branchId: string) => {
      setBranches(prev => prev.filter(b => b.id !== branchId));
      setStocks(prev => prev.filter(s => s.branchId !== branchId));
      setUsers(prev => prev.filter(u => u.branchId !== branchId));
      addNotification('تم حذف الفرع', 'success');
  };

  const addUser = (user: User) => {
    setUsers(prev => [...prev, user]);
    addNotification('تم إضافة المستخدم', 'success');
  };

  const updateStock = (branchId: string, productCode: string, quantity: number) => {
    setStocks(prev => {
        const exists = prev.find(s => s.branchId === branchId && s.productCode === productCode);
        if (exists) {
            return prev.map(s => (s.branchId === branchId && s.productCode === productCode) ? { ...s, quantity } : s);
        } else {
            return [...prev, { branchId, productCode, quantity }];
        }
    });
  };

  const deleteStock = (branchId: string, productCode: string) => {
      setStocks(prev => prev.filter(s => !(s.branchId === branchId && s.productCode === productCode)));
      addNotification('تم حذف الرصيد', 'success');
  };

  const bulkImportProducts = (newProducts: Product[], replace = false) => {
     setProducts(prev => replace ? newProducts : [...prev, ...newProducts.filter(p => !prev.some(x => x.code === p.code))]);
  };
  const bulkImportBranches = (newBranches: Branch[], replace = false) => {
     setBranches(prev => replace ? newBranches : [...prev, ...newBranches.filter(b => !prev.some(x => x.id === b.id))]);
  };
  const bulkImportStock = (newStocks: Stock[], replace = false) => {
     setStocks(prev => replace ? newStocks : [...prev, ...newStocks]);
  };


  const login = (username: string) => {
    const user = users.find(u => u.username === username);
    if (user) {
      setCurrentUser(user);
      return true;
    }
    return false;
  };

  const logout = () => setCurrentUser(null);

  // --- Timer Logic (Updates every 5s) ---
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      
      setRequests(prev => {
        const newReqsToAdd: TransferRequest[] = [];
        const stockUpdates: {branchId: string, productCode: string, delta: number}[] = [];
        let hasChanges = false;
        
        const updatedRequests = prev.map(req => {
          if (req.status === RequestStatus.PENDING && req.expiresAt < now) {
            hasChanges = true;
            
            const expiredReq = { ...req, status: RequestStatus.EXPIRED, updatedAt: now };
            const tried = req.attemptedBranchIds || [];
            
            // Restore Stock to Old Branch (it expired)
            stockUpdates.push({ branchId: req.targetBranchId, productCode: req.productCode, delta: req.quantity });

            // Auto Retry Logic
            // 1. Try single branch
            const nextBranch = findNextBranch(req.requesterBranchId, req.productCode, req.quantity, tried);
            
            if (nextBranch) {
                const nextRequest: TransferRequest = {
                    id: `req-${Date.now()}-auto-${Math.random().toString(36).substr(2, 5)}`,
                    requesterBranchId: req.requesterBranchId,
                    targetBranchId: nextBranch.id,
                    productCode: req.productCode,
                    quantity: req.quantity,
                    status: RequestStatus.PENDING,
                    createdAt: Date.now(),
                    expiresAt: Date.now() + 30 * 60 * 1000,
                    attemptedBranchIds: [...tried, nextBranch.id]
                };
                newReqsToAdd.push(nextRequest);
                // Deduct from New Branch
                stockUpdates.push({ branchId: nextBranch.id, productCode: req.productCode, delta: -req.quantity });

            } else {
                // 2. Try Split (Fallback)
                const splitResult = autoSplitRequest(req.requesterBranchId, req.productCode, req.quantity, [...tried, req.targetBranchId]);
                
                if (splitResult.count > 0) {
                     newReqsToAdd.push(...splitResult.requests);
                     stockUpdates.push(...splitResult.stockUpdates);
                }
            }
            return expiredReq;
          }
          return req;
        });

        if (!hasChanges) return prev;
        
        // Apply Stock Changes in Timer
        if (stockUpdates.length > 0) {
            setStocks(currentStocks => {
                let nextStocks = [...currentStocks];
                stockUpdates.forEach(update => {
                    const idx = nextStocks.findIndex(s => s.branchId === update.branchId && s.productCode === update.productCode);
                    if (idx !== -1) {
                         nextStocks[idx] = { ...nextStocks[idx], quantity: Math.max(0, nextStocks[idx].quantity + update.delta) };
                    }
                });
                return nextStocks;
            });
        }

        return [...updatedRequests, ...newReqsToAdd];
      });
    }, 5000);

    return () => clearInterval(interval);
  }, [findNextBranch, branches, getEffectiveStock, requests, autoSplitRequest]); 

  return (
    <StoreContext.Provider value={{
      currentUser,
      login,
      logout,
      updateUserLocation, // Exported
      users,
      branches,
      products,
      stocks,
      requests,
      shortageReports,
      notifications,
      
      sheetLinks,
      updateSheetLinks,
      refreshDataFromSheets,
      lastSyncTime,

      addNotification,
      removeNotification,
      addUser,
      
      addBranch,
      editBranch,
      deleteBranch,
      
      addProduct,
      editProduct,
      deleteProduct,

      bulkImportProducts,
      bulkImportBranches,
      bulkImportStock,
      
      updateStock,
      deleteStock,

      createRequest,
      createBulkRequest,
      updateRequestQuantity,
      approveRequest,
      rejectRequest,
      cancelRequest,
      deleteRequest,
      assignDriver,
      confirmPickup,
      completeDelivery,
      confirmReception,
      reportShortage,
      resolveShortage,
      archiveShortageNotification,
      resolveDiscrepancy 
    }}>
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore must be used within StoreProvider");
  return context;
};