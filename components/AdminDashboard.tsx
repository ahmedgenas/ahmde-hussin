
import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, CartesianGrid } from 'recharts';
import { RequestStatus, UserRole, User, Branch, Product, Stock, TransferRequest } from '../types';
import { getAdminInsights } from '../services/geminiService';
import { Activity, BrainCircuit, LayoutDashboard, PackagePlus, Users, Building, Database, Save, Info, PlusCircle, Trash2, FileSpreadsheet, DownloadCloud, Edit, Trash, XCircle, AlertTriangle, FileText, Clock, Filter, ArrowRight, Bike, Cloud, RefreshCw, Link2, Snowflake, FileDown } from 'lucide-react';

const AdminDashboard: React.FC = () => {
  const { 
    requests, products, branches, stocks, users, 
    addProduct, editProduct, deleteProduct,
    addUser, 
    addBranch, editBranch, deleteBranch, 
    updateStock, deleteStock,
    sheetLinks, updateSheetLinks, refreshDataFromSheets, lastSyncTime
  } = useStore();
  
  const [activeTab, setActiveTab] = useState<'overview' | 'reports' | 'users' | 'branches' | 'stock' | 'products' | 'import' | 'delivery'>('overview');
  const [aiInsight, setAiInsight] = useState<string>('');
  const [loadingAi, setLoadingAi] = useState(false);

  // Forms State
  const [newUser, setNewUser] = useState<Partial<User>>({ role: UserRole.BRANCH_MANAGER });
  
  // Branch Form State
  const [newBranch, setNewBranch] = useState<Partial<Branch>>({ location: { lat: 30.0, lng: 31.0 } });
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);

  // Product Form State
  const [newProduct, setNewProduct] = useState<Partial<Product>>({ name: '', code: '', barcode: '', isFridge: false });
  const [editingProductCode, setEditingProductCode] = useState<string | null>(null);

  const [stockUpdate, setStockUpdate] = useState({ branchId: '', productCode: '', quantity: 0 });

  // Data Connection State
  const [localLinks, setLocalLinks] = useState({ ...sheetLinks });
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState('');

  // Report Filter State
  const [reportFilter, setReportFilter] = useState<string>('ALL'); // ALL, PENDING, REJECTED, COMPLETED
  const [reportSearch, setReportSearch] = useState('');

  // Stats Calculation
  const total = requests.length;
  const completed = requests.filter(r => r.status === RequestStatus.DELIVERED || r.status === RequestStatus.COMPLETED).length;
  const pending = requests.filter(r => r.status === RequestStatus.PENDING).length;
  const expired = requests.filter(r => r.status === RequestStatus.EXPIRED).length;
  const rejected = requests.filter(r => r.status === RequestStatus.REJECTED).length;

  const statusData = [
    { name: 'مكتمل/واصل', value: completed, color: '#10b981' },
    { name: 'قيد الانتظار', value: pending, color: '#f59e0b' },
    { name: 'منتهي الوقت (لم يرد)', value: expired, color: '#ef4444' },
    { name: 'مرفوض من الفرع', value: rejected, color: '#991b1b' },
  ];

  // Helper for delivery time calculation (Returns KM)
  const getDistanceKm = (loc1: {lat: number, lng: number}, loc2: {lat: number, lng: number}) => {
    if (!loc1 || !loc2) return 0;
    const R = 6371; // Radius of the earth in km
    const dLat = (loc2.lat - loc1.lat) * (Math.PI / 180);
    const dLon = (loc2.lng - loc1.lng) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(loc1.lat * (Math.PI / 180)) * Math.cos(loc2.lat * (Math.PI / 180)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const d = R * c; // Distance in km
    return d;
  };

  const calculateDeliveryMetrics = () => {
      // Only delivered/completed requests that have both pickedUpAt and deliveredAt
      const deliveredReqs = requests.filter(r => 
        (r.status === RequestStatus.DELIVERED || r.status === RequestStatus.COMPLETED) && 
        r.pickedUpAt && r.deliveredAt && r.driverId
      );

      return deliveredReqs.map(req => {
          const from = branches.find(b => b.id === req.targetBranchId);
          const to = branches.find(b => b.id === req.requesterBranchId);
          const driver = users.find(u => u.id === req.driverId);
          
          let distKm = 0;
          let estTimeMins = 0;

          if (from && to) {
              distKm = getDistanceKm(from.location, to.location);
              // Assume motorbike speed ~ 40 km/h
              // Time = (dist / 40) * 60
              // Add 5 mins buffer for traffic/parking
              estTimeMins = Math.round((distKm / 40 * 60) + 5); 
          }

          const actualTimeMs = (req.deliveredAt! - req.pickedUpAt!);
          const actualTimeMins = Math.round(actualTimeMs / 60000);

          return {
              id: req.id,
              driverName: driver?.name || 'Unknown',
              from: from?.name,
              to: to?.name,
              distanceKm: distKm.toFixed(1),
              estimatedMins: estTimeMins,
              actualMins: actualTimeMins,
              diff: actualTimeMins - estTimeMins, // +ve means slower, -ve means faster
              date: req.deliveredAt
          };
      }).sort((a,b) => b.date! - a.date!);
  };

  const handleGenerateInsights = async () => {
    setLoadingAi(true);
    const insight = await getAdminInsights(requests, products, branches);
    setAiInsight(insight);
    setLoadingAi(false);
  };

  // --- Reports Logic ---
  const getBranchPerformance = () => {
      return branches.map(b => {
          // Requests sent TO this branch
          const incomingRequests = requests.filter(r => r.targetBranchId === b.id);
          const totalReceived = incomingRequests.length;
          const rejectedCount = incomingRequests.filter(r => r.status === RequestStatus.REJECTED).length;
          const expiredCount = incomingRequests.filter(r => r.status === RequestStatus.EXPIRED).length;
          
          // Speed Calculation (Only for requests that have been acted upon)
          const answeredRequests = incomingRequests.filter(r => 
              (r.status === RequestStatus.APPROVED || r.status === RequestStatus.DISTRIBUTION || r.status === RequestStatus.REJECTED) && r.updatedAt
          );
          
          let avgResponseTime = 0;
          if (answeredRequests.length > 0) {
              const totalTimeMs = answeredRequests.reduce((acc, r) => acc + (r.updatedAt! - r.createdAt), 0);
              avgResponseTime = totalTimeMs / answeredRequests.length;
          }

          return {
              id: b.id,
              name: b.name,
              totalReceived,
              rejectedCount,
              expiredCount,
              avgResponseTime // in ms
          };
      }).sort((a,b) => b.totalReceived - a.totalReceived);
  };

  const formatDuration = (ms: number) => {
      if (ms === 0) return '-';
      const mins = Math.floor(ms / 60000);
      if (mins < 60) return `${mins} دقيقة`;
      const hours = Math.floor(mins / 60);
      return `${hours} ساعة و ${mins % 60} دقيقة`;
  };

  const filteredReports = requests.filter(r => {
      const statusMatch = 
          reportFilter === 'ALL' ? true :
          reportFilter === 'PENDING' ? r.status === RequestStatus.PENDING :
          reportFilter === 'REJECTED' ? r.status === RequestStatus.REJECTED || r.status === RequestStatus.EXPIRED :
          reportFilter === 'COMPLETED' ? r.status === RequestStatus.COMPLETED || r.status === RequestStatus.DELIVERED || r.status === RequestStatus.DISTRIBUTION :
          true;
      
      const pName = products.find(p => p.code === r.productCode)?.name.toLowerCase() || '';
      const bNameFrom = branches.find(b => b.id === r.requesterBranchId)?.name.toLowerCase() || '';
      const bNameTo = branches.find(b => b.id === r.targetBranchId)?.name.toLowerCase() || '';
      
      const searchMatch = !reportSearch || 
          pName.includes(reportSearch.toLowerCase()) || 
          bNameFrom.includes(reportSearch.toLowerCase()) ||
          bNameTo.includes(reportSearch.toLowerCase()) ||
          r.id.includes(reportSearch);

      return statusMatch && searchMatch;
  });

  // --- Export to CSV Function ---
  const exportToCSV = (data: any[], headers: string[], filename: string) => {
      if (!data || !data.length) {
          alert("لا توجد بيانات للتصدير");
          return;
      }

      // Add BOM for Excel Arabic support
      const BOM = "\uFEFF"; 
      const csvContent = 
          BOM + 
          [
              headers.join(','),
              ...data.map(row => 
                  Object.values(row).map(val => 
                      // Handle commas/quotes in data
                      `"${String(val).replace(/"/g, '""')}"`
                  ).join(',')
              )
          ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `${filename}_${new Date().toLocaleDateString('ar-EG').replace(/\//g,'-')}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
  };

  const exportBranchPerformance = () => {
      const data = getBranchPerformance().map(b => ({
          "اسم الفرع": b.name,
          "إجمالي الوارد": b.totalReceived,
          "عدد المرفوض": b.rejectedCount,
          "عدد المنتهي (تجاهل)": b.expiredCount,
          "متوسط سرعة الرد (دقيقة)": Math.round(b.avgResponseTime / 60000)
      }));
      exportToCSV(data, Object.keys(data[0]), "تقرير_أداء_الفروع");
  };

  const exportRequestLog = () => {
      const data = filteredReports.map(req => ({
          "التاريخ": new Date(req.createdAt).toLocaleDateString('ar-EG'),
          "الوقت": new Date(req.createdAt).toLocaleTimeString('ar-EG'),
          "من فرع": branches.find(b => b.id === req.requesterBranchId)?.name || req.requesterBranchId,
          "إلى فرع": branches.find(b => b.id === req.targetBranchId)?.name || req.targetBranchId,
          "الصنف": products.find(p => p.code === req.productCode)?.name || req.productCode,
          "الكود": req.productCode,
          "الكمية": req.quantity,
          "الحالة": req.status,
          "سبب الرفض": req.rejectionReason || '-'
      }));
      exportToCSV(data, Object.keys(data[0]), "سجل_الطلبات_التفصيلي");
  };

  const exportDeliveryReport = () => {
      const data = deliveryMetrics.map(m => ({
          "التاريخ": new Date(m.date!).toLocaleDateString('ar-EG'),
          "المندوب": m.driverName,
          "من": m.from,
          "إلى": m.to,
          "المسافة (كم)": m.distanceKm,
          "وقت متوقع (د)": m.estimatedMins,
          "وقت فعلي (د)": m.actualMins,
          "الفارق": m.diff
      }));
      exportToCSV(data, Object.keys(data[0]), "تقرير_أداء_المناديب");
  };
  
  const exportStock = () => {
      const data = stocks.map(s => ({
          "اسم الفرع": branches.find(b => b.id === s.branchId)?.name || s.branchId,
          "كود الصنف": s.productCode,
          "اسم الصنف": products.find(p => p.code === s.productCode)?.name || s.productCode,
          "الرصيد": s.quantity
      }));
      exportToCSV(data, Object.keys(data[0]), "تقرير_المخزون_الحالي");
  };


  // --- Connection Handlers ---
  const handleSaveLinks = () => {
      updateSheetLinks(localLinks);
      alert("تم حفظ الروابط بنجاح. سيتم استخدامها للتحديث التلقائي.");
  };

  const handleManualSync = async () => {
      setIsSyncing(true);
      setSyncStatusMsg("جاري الاتصال بجوجل شيت...");
      
      // Save current inputs first to context
      updateSheetLinks(localLinks);
      
      try {
          const msg = await refreshDataFromSheets();
          setSyncStatusMsg(msg);
      } catch (e) {
          setSyncStatusMsg("فشل التحديث. تأكد من صحة الروابط.");
      }
      setIsSyncing(false);
  };


  // --- User Handlers ---
  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if(newUser.username && newUser.name && newUser.role) {
        addUser({
            id: `user-${Date.now()}`,
            username: newUser.username,
            name: newUser.name,
            role: newUser.role,
            branchId: newUser.branchId
        } as User);
        setNewUser({ role: UserRole.BRANCH_MANAGER, username: '', name: '', branchId: '' });
        alert('تم إضافة المستخدم');
    }
  };

  // --- Branch Handlers ---
  const handleBranchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if(!newBranch.name || !newBranch.address) return;

    if (editingBranchId) {
        editBranch({
            id: editingBranchId,
            name: newBranch.name,
            address: newBranch.address,
            location: newBranch.location || { lat: 30, lng: 31 }
        } as Branch);
        setEditingBranchId(null);
        alert('تم تحديث الفرع');
    } else {
        addBranch({
            id: `b-${Date.now()}`,
            name: newBranch.name,
            address: newBranch.address,
            location: newBranch.location || { lat: 30, lng: 31 }
        } as Branch);
        alert('تم إضافة الفرع');
    }
    setNewBranch({ name: '', address: '', location: { lat: 30, lng: 31 } });
  };

  const startEditBranch = (b: Branch) => {
      setNewBranch({ name: b.name, address: b.address, location: b.location });
      setEditingBranchId(b.id);
  };

  const handleDeleteBranch = (id: string) => {
      if(window.confirm('هل أنت متأكد من حذف هذا الفرع؟ سيتم حذف جميع الأرصدة التابعة له.')) {
          deleteBranch(id);
      }
  };

  // --- Product Handlers ---
  const handleProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if(!newProduct.name || !newProduct.code) return;

    if (editingProductCode) {
        editProduct({
            code: editingProductCode,
            name: newProduct.name!,
            barcode: newProduct.barcode || newProduct.code!,
            isFridge: newProduct.isFridge
        });
        setEditingProductCode(null);
        alert('تم تحديث الصنف');
    } else {
        addProduct({
            name: newProduct.name!,
            code: newProduct.code!,
            barcode: newProduct.barcode || newProduct.code!,
            isFridge: newProduct.isFridge
        });
        alert('تم إضافة الصنف');
    }
    setNewProduct({ name: '', code: '', barcode: '', isFridge: false });
  };

  const startEditProduct = (p: Product) => {
      setNewProduct({ name: p.name, code: p.code, barcode: p.barcode, isFridge: p.isFridge });
      setEditingProductCode(p.code);
  };

  const handleDeleteProduct = (code: string) => {
      if(window.confirm('هل أنت متأكد من حذف هذا الصنف؟ سيتم حذفه من جميع الأرصدة.')) {
          deleteProduct(code);
      }
  };


  // --- Stock Handlers ---
  const handleUpdateStock = (e: React.FormEvent) => {
    e.preventDefault();
    if(stockUpdate.branchId && stockUpdate.productCode) {
        updateStock(stockUpdate.branchId, stockUpdate.productCode, Number(stockUpdate.quantity));
        alert('تم تحديث الرصيد');
    }
  };

  const handleDeleteStock = (branchId: string, productCode: string) => {
      if(window.confirm('هل تريد حذف سجل الرصيد هذا؟')) {
          deleteStock(branchId, productCode);
      }
  };

  const deliveryMetrics = calculateDeliveryMetrics();
  const deliveryChartData = deliveryMetrics.slice(0, 10).map(m => ({
    name: m.driverName,
    estimated: m.estimatedMins,
    actual: m.actualMins
  }));

  return (
    <div className="space-y-6">
      {/* Tab Navigation */}
      <div className="flex flex-wrap bg-white rounded-lg shadow p-1">
        <TabButton id="overview" label="نظرة عامة" icon={<LayoutDashboard size={18} />} active={activeTab} set={setActiveTab} />
        <TabButton id="reports" label="التقارير وسرعة الرد" icon={<FileText size={18} />} active={activeTab} set={setActiveTab} />
        <TabButton id="delivery" label="أداء المناديب" icon={<Bike size={18} />} active={activeTab} set={setActiveTab} />
        <TabButton id="branches" label="إدارة الفروع" icon={<Building size={18} />} active={activeTab} set={setActiveTab} />
        <TabButton id="users" label="المستخدمين" icon={<Users size={18} />} active={activeTab} set={setActiveTab} />
        <TabButton id="stock" label="إدارة المخزون" icon={<Database size={18} />} active={activeTab} set={setActiveTab} />
        <TabButton id="products" label="الأصناف" icon={<PackagePlus size={18} />} active={activeTab} set={setActiveTab} />
        <TabButton id="import" label="إعدادات الربط السحابي" icon={<Cloud size={18} />} active={activeTab} set={setActiveTab} />
      </div>

      {/* --- OVERVIEW TAB --- */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-fade-in">
          {/* Algorithm Info Box */}
          <div className="bg-blue-50 border-r-4 border-blue-500 p-4 rounded shadow-sm text-sm text-gray-900 flex items-start gap-3">
             <Info className="flex-shrink-0 mt-0.5 text-blue-600" size={20} />
             <div>
                             <p> بفضل الله وتوجيهات د احمد عباس وافكار ا:اسلام حاولت اعمل الي عليا علي بركة الله:</p>
                            <p> --------------------------------------------------------------------------------:</p>
                <strong className="block text-lg mb-1 text-black">آلية البحث في النظام:</strong>

                <p>عند طلب صنف، يقوم النظام بالبحث في قاعدة البيانات وفق الخطوات التالية:</p>
                <ol className="list-decimal list-inside mt-1 space-y-1">
                    <li>تحديد الفروع التي تمتلك <strong>الكمية المطلوبة</strong> في رصيدها الحالي.</li>
                    <li>استبعاد الفرع الطالب واستبعاد الفروع التي تم المحاولة معها سابقاً وفشلت.</li>
                    <li>ترتيب الفروع المؤهلة حسب <strong>الأقرب جغرافياً</strong> (المسافة بالكيلومتر).</li>
                    <li>إرسال الطلب لأقرب فرع، وفي حال عدم الرد خلال 30 دقيقة، ينتقل تلقائياً للفرع التالي.</li>
                </ol>
             </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <StatCard title="إجمالي الطلبات" value={total} color="bg-blue-500" />
            <StatCard title="تم التسليم" value={completed} color="bg-green-500" />
            <StatCard title="معلق حالياً" value={pending} color="bg-yellow-500" />
            <StatCard title="لم يتم الرد (Expired)" value={expired} color="bg-red-500" />
            <StatCard title="مرفوض (Rejected)" value={rejected} color="bg-red-800" />
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-lg shadow-md lg:col-span-2 border-t-4 border-orange-400">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-black flex items-center gap-2">
                  <BrainCircuit className="text-orange-600" />
                  المحلل الذكي (TAY GROUP AI)
                </h3>
                <button
                  onClick={handleGenerateInsights}
                  disabled={loadingAi}
                  className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 disabled:opacity-50 transition text-sm"
                >
                  {loadingAi ? 'جاري التحليل...' : 'توليد تقرير تحليلي'}
                </button>
              </div>
              <div className="bg-gray-50 p-4 rounded-lg min-h-[100px] text-gray-900 leading-relaxed border border-gray-200">
                {aiInsight ? (
                  <div dangerouslySetInnerHTML={{ __html: aiInsight }} />
                ) : (
                  <p className="text-gray-500 text-sm">
                    اضغط الزر أعلاه للحصول على تحليل ذكي للأداء، بما في ذلك الفروع التي تتأخر في الرد (Expired) أو ترفض الطلبات بكثرة.
                  </p>
                )}
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-md h-80">
              <h3 className="font-bold mb-4 text-black">حالة الطلبات</h3>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData} cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                    {statusData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* --- DELIVERY REPORT TAB (NEW) --- */}
      {activeTab === 'delivery' && (
        <div className="space-y-6 animate-fade-in">
           <div className="bg-white p-6 rounded-lg shadow-md border-t-4 border-blue-600">
               <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-xl text-black flex items-center gap-2">
                        <Bike className="text-blue-600" />
                        تحليل أداء المناديب (تتبع الوقت الفعلي vs المتوقع)
                    </h3>
                    <button onClick={exportDeliveryReport} className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded text-sm font-bold hover:bg-green-700">
                        <FileDown size={16} /> تصدير Excel (CSV)
                    </button>
               </div>
               <p className="text-sm text-gray-600 mb-6">
                  ولسه نشوف رائي القصراوي😄 يتم حساب الوقت المتوقع بناءً على المسافة بين الفروع وسرعة متوسطة للدراجة البخارية (40 كم/س) + 5 دقائق وقت انتظار.
               </p>

               {/* Add Chart Here */}
               {deliveryChartData.length > 0 && (
                 <div className="h-80 bg-gray-50 p-4 rounded-lg shadow-inner mb-8 border border-gray-200">
                    <h4 className="font-bold mb-4 text-center text-gray-700 text-sm">مقارنة الوقت الفعلي vs المتوقع (آخر 10 عمليات)</h4>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={deliveryChartData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                            <XAxis dataKey="name" tick={{fontSize: 10, fill: '#374151'}} />
                            <YAxis label={{ value: 'دقيقة', angle: -90, position: 'insideLeft', fill: '#6b7280', fontSize: 12 }} tick={{fill: '#6b7280'}} />
                            <Tooltip contentStyle={{backgroundColor: '#fff', borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'}} />
                            <Legend wrapperStyle={{paddingTop: '10px'}} />
                            <Bar dataKey="estimated" name="الوقت المتوقع اسكوتر)" fill="#93c5fd" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="actual" name="الوقت الفعلي" fill="#2563eb" radius={[4, 4, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                 </div>
               )}

               <div className="overflow-x-auto">
                   <table className="w-full text-right text-sm">
                       <thead className="bg-gray-100 text-black">
                           <tr>
                               <th className="p-3">التاريخ</th>
                               <th className="p-3">المندوب</th>
                               <th className="p-3">من فرع</th>
                               <th className="p-3">إلى فرع</th>
                               <th className="p-3">المسافة</th>
                               <th className="p-3">الوقت المتوقع</th>
                               <th className="p-3">الوقت الفعلي</th>
                               <th className="p-3">التقييم</th>
                           </tr>
                       </thead>
                       <tbody className="divide-y">
                           {deliveryMetrics.length === 0 ? (
                               <tr><td colSpan={8} className="p-6 text-center text-gray-500">لا توجد عمليات توصيل مكتملة بعد</td></tr>
                           ) : (
                               deliveryMetrics.map(d => (
                                   <tr key={d.id} className="hover:bg-gray-50">
                                       <td className="p-3 text-black font-bold">{new Date(d.date!).toLocaleDateString('ar-EG')}</td>
                                       <td className="p-3 font-black text-black">{d.driverName}</td>
                                       <td className="p-3 text-black font-medium">{d.from}</td>
                                       <td className="p-3 text-black font-medium">{d.to}</td>
                                       <td className="p-3 font-mono text-black font-bold">{d.distanceKm} km</td>
                                       <td className="p-3 font-mono text-black font-bold">{d.estimatedMins} دقيقة</td>
                                       <td className="p-3 font-mono font-black text-black">{d.actualMins} دقيقة</td>
                                       <td className="p-3">
                                           {d.diff <= 0 ? (
                                               <span className="bg-green-100 text-green-800 px-2 py-1 rounded text-xs font-bold">سريع ({Math.abs(d.diff)}د-)</span>
                                           ) : d.diff <= 10 ? (
                                               <span className="bg-yellow-100 text-yellow-800 px-2 py-1 rounded text-xs font-bold">مقبول ({d.diff}د+)</span>
                                           ) : (
                                               <span className="bg-red-100 text-red-800 px-2 py-1 rounded text-xs font-bold">متأخر ({d.diff}د+)</span>
                                           )}
                                       </td>
                                   </tr>
                               ))
                           )}
                       </tbody>
                   </table>
               </div>
           </div>
        </div>
      )}

      {/* --- REPORTS TAB --- */}
      {activeTab === 'reports' && (
        <div className="space-y-8 animate-fade-in">
            {/* Section 1: Branch Performance Metrics */}
            <div className="bg-white p-6 rounded-lg shadow-md border-t-4 border-purple-500">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-xl flex items-center gap-2 text-black">
                        <Activity className="text-purple-600" />
                        تحليل كفاءة وسرعة رد الفروع
                    </h3>
                    <button onClick={exportBranchPerformance} className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded text-sm font-bold hover:bg-green-700">
                        <FileDown size={16} /> تصدير Excel (CSV)
                    </button>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-right text-sm">
                        <thead className="bg-gray-100 text-black">
                            <tr>
                                <th className="p-3">الفرع</th>
                                <th className="p-3">عدد الطلبات الواردة إليه</th>
                                <th className="p-3">متوسط سرعة الرد</th>
                                <th className="p-3">نسبة التجاهل (Expired)</th>
                                <th className="p-3">نسبة الرفض</th>
                                <th className="p-3">التقييم</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {getBranchPerformance().map(stat => {
                                const expiredRate = stat.totalReceived > 0 ? (stat.expiredCount / stat.totalReceived) * 100 : 0;
                                const isSlow = stat.avgResponseTime > 15 * 60000; // Slower than 15 mins
                                const isBad = expiredRate > 20; // More than 20% expired

                                return (
                                    <tr key={stat.id} className="hover:bg-gray-50">
                                        <td className="p-3 font-black text-black">{stat.name}</td>
                                        <td className="p-3 text-black font-bold">{stat.totalReceived}</td>
                                        <td className={`p-3 font-mono font-bold ${isSlow ? 'text-red-600' : 'text-green-600'}`}>
                                            {formatDuration(stat.avgResponseTime)}
                                        </td>
                                        <td className={`p-3 font-bold ${isBad ? 'text-red-600' : 'text-black'}`}>
                                            {expiredRate.toFixed(1)}% <span className="text-xs font-normal text-gray-900">({stat.expiredCount})</span>
                                        </td>
                                        <td className="p-3 text-black font-bold">
                                            {stat.totalReceived > 0 ? ((stat.rejectedCount / stat.totalReceived) * 100).toFixed(1) : 0}%
                                        </td>
                                        <td className="p-3">
                                            {!isBad && !isSlow ? 
                                                <span className="bg-green-100 text-green-800 px-2 py-1 rounded text-xs">ممتاز</span> :
                                                isBad ? <span className="bg-red-100 text-red-800 px-2 py-1 rounded text-xs">يحتاج متابعة</span> :
                                                <span className="bg-yellow-100 text-yellow-800 px-2 py-1 rounded text-xs">بطيء</span>
                                            }
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Section 2: Detailed Request Log */}
            <div className="bg-white p-6 rounded-lg shadow-md border-t-4 border-orange-500">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                    <h3 className="font-bold text-xl text-black flex items-center gap-2">
                        <FileText className="text-orange-600" />
                        سجل الطلبات التفصيلي
                    </h3>
                    
                    <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto items-center">
                        <button onClick={exportRequestLog} className="flex items-center gap-2 bg-green-600 text-white px-3 py-2 rounded text-sm font-bold hover:bg-green-700 whitespace-nowrap">
                            <FileDown size={16} /> تصدير
                        </button>

                        <div className="flex border border-gray-300 rounded-lg overflow-hidden">
                            <button onClick={() => setReportFilter('ALL')} className={`px-4 py-2 text-sm font-bold ${reportFilter === 'ALL' ? 'bg-black text-white' : 'bg-white text-gray-700'}`}>الكل</button>
                            <button onClick={() => setReportFilter('PENDING')} className={`px-4 py-2 text-sm font-bold ${reportFilter === 'PENDING' ? 'bg-yellow-500 text-white' : 'bg-white text-gray-700'}`}>معلق</button>
                            <button onClick={() => setReportFilter('REJECTED')} className={`px-4 py-2 text-sm font-bold ${reportFilter === 'REJECTED' ? 'bg-red-500 text-white' : 'bg-white text-gray-700'}`}>مرفوض/منتهي</button>
                            <button onClick={() => setReportFilter('COMPLETED')} className={`px-4 py-2 text-sm font-bold ${reportFilter === 'COMPLETED' ? 'bg-green-500 text-white' : 'bg-white text-gray-700'}`}>مكتمل</button>
                        </div>
                        <input 
                            type="text" 
                            placeholder="بحث (اسم الفرع، الصنف...)" 
                            value={reportSearch}
                            onChange={(e) => setReportSearch(e.target.value)}
                            className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                        />
                    </div>
                </div>

                <div className="overflow-x-auto max-h-[600px]">
                    <table className="w-full text-right text-sm">
                        <thead className="bg-gray-100 sticky top-0 text-black">
                            <tr>
                                <th className="p-3">التاريخ</th>
                                <th className="p-3">من (الطالب)</th>
                                <th className="p-3">إلى (المستهدف)</th>
                                <th className="p-3">الصنف والكمية</th>
                                <th className="p-3">الحالة</th>
                                <th className="p-3">مدة الرد / الملاحظات</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {filteredReports.sort((a,b) => b.createdAt - a.createdAt).map(req => {
                                const fromName = branches.find(b => b.id === req.requesterBranchId)?.name || req.requesterBranchId;
                                const toName = branches.find(b => b.id === req.targetBranchId)?.name || req.targetBranchId;
                                const prodName = products.find(p => p.code === req.productCode)?.name || req.productCode;
                                
                                const duration = req.updatedAt ? formatDuration(req.updatedAt - req.createdAt) : '-';

                                return (
                                    <tr key={req.id} className="hover:bg-gray-50">
                                        <td className="p-3 text-gray-600">
                                            {new Date(req.createdAt).toLocaleDateString('ar-EG')}
                                            <div className="text-xs">{new Date(req.createdAt).toLocaleTimeString('ar-EG')}</div>
                                        </td>
                                        <td className="p-3 font-semibold text-black">{fromName}</td>
                                        <td className="p-3 flex items-center gap-2 text-black">
                                            <ArrowRight size={14} className="text-gray-400" />
                                            {toName}
                                        </td>
                                        <td className="p-3 font-bold text-black">
                                            {prodName}
                                            <div className="text-xs font-normal text-gray-500">كمية: {req.quantity}</div>
                                        </td>
                                        <td className="p-3">
                                            <span className={`px-2 py-1 rounded text-xs font-bold 
                                                ${req.status === RequestStatus.PENDING ? 'bg-yellow-100 text-yellow-800' : 
                                                  req.status === RequestStatus.REJECTED || req.status === RequestStatus.EXPIRED ? 'bg-red-100 text-red-800' :
                                                  'bg-green-100 text-green-800'}`}>
                                                {req.status}
                                            </span>
                                        </td>
                                        <td className="p-3 text-gray-700">
                                            {req.status === RequestStatus.PENDING ? (
                                                <span className="flex items-center gap-1 text-orange-600 font-bold text-xs"><Clock size={12}/> جاري الانتظار...</span>
                                            ) : (
                                                <div className="flex flex-col">
                                                    <span className="font-mono text-xs mb-1">استغرق: {duration}</span>
                                                    {req.rejectionReason && <span className="text-red-600 text-xs">{req.rejectionReason}</span>}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
      )}

      {/* --- BRANCHES TAB --- */}
      {activeTab === 'branches' && (
        <div className="grid lg:grid-cols-3 gap-6 animate-fade-in">
           <div className="lg:col-span-1 bg-white p-6 rounded-lg shadow-md h-fit">
              <h3 className="font-bold text-lg mb-4 flex items-center gap-2 text-black">
                  {editingBranchId ? <Edit size={18} /> : <PlusCircle size={18}/>} 
                  {editingBranchId ? 'تعديل فرع' : 'إضافة فرع جديد'}
              </h3>
              <form onSubmit={handleBranchSubmit} className="space-y-4">
                  <input type="text" placeholder="اسم الفرع" className="input-field" 
                      value={newBranch.name || ''} onChange={e => setNewBranch({...newBranch, name: e.target.value})} required />
                  <input type="text" placeholder="العنوان" className="input-field" 
                      value={newBranch.address || ''} onChange={e => setNewBranch({...newBranch, address: e.target.value})} required />
                  <div className="grid grid-cols-2 gap-2">
                     <input type="number" step="0.0001" placeholder="Lat" className="input-field"
                        value={newBranch.location?.lat} onChange={e => setNewBranch({...newBranch, location: { ...newBranch.location!, lat: parseFloat(e.target.value) }})} />
                     <input type="number" step="0.0001" placeholder="Lng" className="input-field"
                        value={newBranch.location?.lng} onChange={e => setNewBranch({...newBranch, location: { ...newBranch.location!, lng: parseFloat(e.target.value) }})} />
                  </div>
                  <button className="btn-primary w-full">{editingBranchId ? 'تحديث' : 'حفظ الفرع'}</button>
                  {editingBranchId && (
                      <button type="button" onClick={() => { setEditingBranchId(null); setNewBranch({name:'', address: '', location: {lat:30, lng:31}}); }} className="w-full text-red-600 text-sm mt-2">إلغاء التعديل</button>
                  )}
              </form>
           </div>
           <div className="lg:col-span-2 bg-white p-6 rounded-lg shadow-md">
              <h3 className="font-bold text-lg mb-4 text-black">قائمة الفروع ({branches.length})</h3>
              <div className="overflow-auto max-h-[500px]">
                  <table className="w-full text-right text-sm">
                      <thead className="bg-gray-100 sticky top-0 text-black">
                          <tr>
                              <th className="p-3">ID (للربط)</th>
                              <th className="p-3">الاسم</th>
                              <th className="p-3">العنوان</th>
                              <th className="p-3">الموقع</th>
                              <th className="p-3">إجراءات</th>
                          </tr>
                      </thead>
                      <tbody className="divide-y">
                          {branches.map(b => (
                              <tr key={b.id}>
                                  <td className="p-3 font-mono text-xs text-orange-600 font-bold select-all" title="اضغط للنسخ">{b.id}</td>
                                  <td className="p-3 font-semibold text-gray-900">{b.name}</td>
                                  <td className="p-3 text-gray-900">{b.address}</td>
                                  <td className="p-3 font-mono text-xs text-black">{b.location.lat.toFixed(4)}, {b.location.lng.toFixed(4)}</td>
                                  <td className="p-3 flex gap-2">
                                      <button onClick={() => startEditBranch(b)} className="text-blue-600 hover:text-blue-800 p-1"><Edit size={16}/></button>
                                      <button onClick={() => handleDeleteBranch(b.id)} className="text-red-600 hover:text-red-800 p-1"><Trash size={16}/></button>
                                  </td>
                              </tr>
                          ))}
                      </tbody>
                  </table>
              </div>
           </div>
        </div>
      )}

      {/* --- USERS TAB --- */}
      {activeTab === 'users' && (
        <div className="grid lg:grid-cols-3 gap-6 animate-fade-in">
           <div className="lg:col-span-1 bg-white p-6 rounded-lg shadow-md h-fit">
              <h3 className="font-bold text-lg mb-4 flex items-center gap-2 text-black"><PlusCircle size={18}/> إضافة مستخدم</h3>
              <form onSubmit={handleAddUser} className="space-y-4">
                  <input type="text" placeholder="اسم المستخدم (للدخول)" className="input-field"
                      value={newUser.username || ''} onChange={e => setNewUser({...newUser, username: e.target.value})} required />
                  <input type="text" placeholder="الاسم الكامل" className="input-field"
                      value={newUser.name || ''} onChange={e => setNewUser({...newUser, name: e.target.value})} required />
                  <select className="input-field" 
                      value={newUser.role} onChange={e => setNewUser({...newUser, role: e.target.value as UserRole})}>
                      <option value={UserRole.BRANCH_MANAGER}>مدير فرع</option>
                      <option value={UserRole.DISTRIBUTION}>مسئول توزيع</option>
                      <option value={UserRole.DELIVERY}>سائق / دليفري</option>
                      <option value={UserRole.ADMIN}>أدمن</option>
                  </select>
                  {newUser.role === UserRole.BRANCH_MANAGER && (
                      <select className="input-field"
                          value={newUser.branchId || ''} onChange={e => setNewUser({...newUser, branchId: e.target.value})}>
                          <option value="">-- اختر الفرع --</option>
                          {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                  )}
                  <button className="btn-primary w-full">حفظ المستخدم</button>
              </form>
           </div>
           <div className="lg:col-span-2 bg-white p-6 rounded-lg shadow-md">
              <h3 className="font-bold text-lg mb-4 text-black">قائمة المستخدمين ({users.length})</h3>
              <div className="overflow-auto max-h-[500px]">
                  <table className="w-full text-right text-sm">
                      <thead className="bg-gray-100 sticky top-0 text-black">
                          <tr>
                              <th className="p-3">الاسم</th>
                              <th className="p-3">اسم الدخول</th>
                              <th className="p-3">الصلاحية</th>
                              <th className="p-3">الفرع</th>
                          </tr>
                      </thead>
                      <tbody className="divide-y">
                          {users.map(u => (
                              <tr key={u.id}>
                                  <td className="p-3 font-semibold text-gray-900">{u.name}</td>
                                  <td className="p-3 font-mono text-gray-900">{u.username}</td>
                                  <td className="p-3"><span className="bg-gray-200 text-black px-2 py-1 rounded text-xs">{u.role}</span></td>
                                  <td className="p-3 text-gray-900">{branches.find(b => b.id === u.branchId)?.name || '-'}</td>
                              </tr>
                          ))}
                      </tbody>
                  </table>
              </div>
           </div>
        </div>
      )}

      {/* --- STOCK TAB --- */}
      {activeTab === 'stock' && (
        <div className="grid lg:grid-cols-3 gap-6 animate-fade-in">
           <div className="lg:col-span-1 bg-white p-6 rounded-lg shadow-md h-fit">
              <h3 className="font-bold text-lg mb-4 flex items-center gap-2 text-black"><Database size={18}/> تحديث الرصيد</h3>
              <form onSubmit={handleUpdateStock} className="space-y-4">
                  <div>
                      <label className="block text-xs mb-1 font-bold text-gray-500">اختر الفرع</label>
                      <select className="input-field" required
                          value={stockUpdate.branchId} onChange={e => setStockUpdate({...stockUpdate, branchId: e.target.value})}>
                          <option value="">-- اختر --</option>
                          {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                  </div>
                  <div>
                      <label className="block text-xs mb-1 font-bold text-gray-500">اختر الصنف</label>
                      <select className="input-field" required
                          value={stockUpdate.productCode} onChange={e => setStockUpdate({...stockUpdate, productCode: e.target.value})}>
                          <option value="">-- اختر --</option>
                          {products.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}
                      </select>
                  </div>
                  <div>
                      <label className="block text-xs mb-1 font-bold text-gray-500">الكمية الجديدة</label>
                      <input type="number" className="input-field" required min="0"
                          value={stockUpdate.quantity} onChange={e => setStockUpdate({...stockUpdate, quantity: parseInt(e.target.value)})} />
                  </div>
                  <button className="btn-primary w-full">تحديث الرصيد</button>
              </form>
           </div>
           <div className="lg:col-span-2 bg-white p-6 rounded-lg shadow-md">
              <div className="flex justify-between items-center mb-4">
                  <h3 className="font-bold text-lg text-black">أرصدة الفروع الحالية</h3>
                  <button onClick={exportStock} className="flex items-center gap-2 bg-green-600 text-white px-3 py-1.5 rounded text-sm font-bold hover:bg-green-700">
                      <FileDown size={16} /> تصدير
                  </button>
              </div>
              <div className="overflow-auto max-h-[500px]">
                  <table className="w-full text-right text-sm">
                      <thead className="bg-gray-100 sticky top-0 text-black">
                          <tr>
                              <th className="p-3">الفرع</th>
                              <th className="p-3">الصنف</th>
                              <th className="p-3">الكمية</th>
                              <th className="p-3">حذف</th>
                          </tr>
                      </thead>
                      <tbody className="divide-y">
                          {stocks.length === 0 ? <tr><td colSpan={4} className="p-4 text-center">لا توجد بيانات أرصدة</td></tr> : null}
                          {stocks.map((s, idx) => (
                              <tr key={idx}>
                                  <td className="p-3 text-gray-900">{branches.find(b => b.id === s.branchId)?.name || s.branchId}</td>
                                  <td className="p-3 font-semibold text-gray-900">{products.find(p => p.code === s.productCode)?.name || s.productCode}</td>
                                  <td className="p-3 font-bold text-black">{s.quantity}</td>
                                  <td className="p-3">
                                      <button onClick={() => handleDeleteStock(s.branchId, s.productCode)} className="text-red-500 hover:text-red-700">
                                          <XCircle size={16} />
                                      </button>
                                  </td>
                              </tr>
                          ))}
                      </tbody>
                  </table>
              </div>
           </div>
        </div>
      )}
      
      {/* --- PRODUCTS TAB --- */}
      {activeTab === 'products' && (
        <div className="grid lg:grid-cols-3 gap-6 animate-fade-in">
           <div className="lg:col-span-1 bg-white p-6 rounded-lg shadow-md h-fit">
              <h3 className="font-bold text-lg mb-4 flex items-center gap-2 text-black">
                  {editingProductCode ? <Edit size={18}/> : <PackagePlus size={18}/>}
                  {editingProductCode ? 'تعديل صنف' : 'إضافة صنف'}
              </h3>
              <form onSubmit={handleProductSubmit} className="space-y-4">
                  <input type="text" placeholder="اسم الصنف" className="input-field"
                      value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} required />
                  <input type="text" placeholder="الكود" className="input-field" disabled={!!editingProductCode}
                      value={newProduct.code} onChange={e => setNewProduct({...newProduct, code: e.target.value})} required />
                  <input type="text" placeholder="الباركود (اختياري)" className="input-field"
                      value={newProduct.barcode} onChange={e => setNewProduct({...newProduct, barcode: e.target.value})} />
                  
                  {/* Fridge Checkbox */}
                  <label className="flex items-center gap-3 bg-blue-50 p-3 rounded border border-blue-200 cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={newProduct.isFridge || false}
                        onChange={e => setNewProduct({...newProduct, isFridge: e.target.checked})}
                        className="w-5 h-5 accent-blue-600"
                      />
                      <span className="text-sm font-bold text-blue-900 flex items-center gap-2">
                          <Snowflake size={16} /> يحتاج ثلج (ثلاجة)
                      </span>
                  </label>

                  <button className="btn-primary w-full">{editingProductCode ? 'تحديث' : 'حفظ'}</button>
                  {editingProductCode && (
                      <button type="button" onClick={() => { setEditingProductCode(null); setNewProduct({name:'', code: '', barcode: '', isFridge: false}); }} className="w-full text-red-600 text-sm mt-2">إلغاء التعديل</button>
                  )}
              </form>
           </div>
           <div className="lg:col-span-2 bg-white p-6 rounded-lg shadow-md">
              <h3 className="font-bold text-lg mb-4 text-black">قائمة الأصناف ({products.length})</h3>
              <div className="overflow-auto max-h-[500px]">
                  <table className="w-full text-right text-sm">
                      <thead className="bg-gray-100 sticky top-0 text-black">
                          <tr>
                              <th className="p-3">الكود</th>
                              <th className="p-3">الاسم</th>
                              <th className="p-3">الباركود</th>
                              <th className="p-3">خصائص</th>
                              <th className="p-3">إجراءات</th>
                          </tr>
                      </thead>
                      <tbody className="divide-y">
                          {products.map(p => (
                              <tr key={p.code}>
                                  <td className="p-3 font-mono text-black">{p.code}</td>
                                  <td className="p-3 font-semibold text-gray-900 flex items-center gap-2">
                                      {p.name}
                                  </td>
                                  <td className="p-3 text-gray-600">{p.barcode}</td>
                                  <td className="p-3">
                                      {p.isFridge && (
                                          <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs font-bold flex items-center gap-1 w-fit">
                                              <Snowflake size={12} /> ثلاجة
                                          </span>
                                      )}
                                  </td>
                                  <td className="p-3 flex gap-2">
                                      <button onClick={() => startEditProduct(p)} className="text-blue-600 hover:text-blue-800 p-1"><Edit size={16}/></button>
                                      <button onClick={() => handleDeleteProduct(p.code)} className="text-red-600 hover:text-red-800 p-1"><Trash size={16}/></button>
                                  </td>
                              </tr>
                          ))}
                      </tbody>
                  </table>
              </div>
           </div>
        </div>
      )}

      {/* --- IMPORT TAB (NEW LINK SETTINGS) --- */}
      {activeTab === 'import' && (
        <div className="bg-white p-6 rounded-lg shadow-md animate-fade-in border-t-4 border-green-500">
           <h3 className="font-bold text-xl mb-4 flex items-center gap-2 text-black">
               <Cloud className="text-green-600" /> 
               إعدادات الربط السحابي (Google Sheets Auto-Sync)
           </h3>
           
           <div className="grid lg:grid-cols-2 gap-8">
               <div className="space-y-6">
                   <p className="text-gray-700 text-sm leading-relaxed">
                       يمكنك ربط النظام بملفات Google Sheets مباشرة. سيقوم النظام <strong>بتحديث البيانات تلقائياً</strong> عند بدء التشغيل كل مرة، مما يضمن أن الفروع والأصناف والأرصدة محدثة دائماً.
                   </p>

                   {/* Last Sync Status */}
                   <div className="bg-gray-50 border border-gray-200 p-4 rounded-lg flex justify-between items-center">
                       <div>
                           <p className="text-xs font-bold text-gray-500">حالة الربط:</p>
                           <p className="font-bold text-green-700 flex items-center gap-2">
                               {lastSyncTime ? `آخر تحديث: ${new Date(lastSyncTime).toLocaleString('ar-EG')}` : 'لم يتم التزامن بعد'}
                           </p>
                       </div>
                       <button 
                         onClick={handleManualSync}
                         disabled={isSyncing}
                         className="flex items-center gap-2 bg-black text-white px-4 py-2 rounded text-sm font-bold hover:bg-gray-800 disabled:opacity-50"
                       >
                           <RefreshCw size={16} className={isSyncing ? "animate-spin" : ""} />
                           {isSyncing ? 'جاري التزامن...' : 'مزامنة الآن'}
                       </button>
                   </div>
                   {syncStatusMsg && (
                       <p className={`text-xs font-bold p-2 rounded ${syncStatusMsg.includes('نجاح') ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                           {syncStatusMsg}
                       </p>
                   )}

                   <div className="space-y-4">
                       <div>
                           <label className="flex items-center gap-2 font-bold text-sm mb-1 text-black">
                               <Link2 size={16} /> رابط ملف الأصناف (Products CSV)
                           </label>
                           <input 
                               type="text" 
                               placeholder="https://docs.google.com/.../pub?output=csv" 
                               className="input-field font-mono text-xs"
                               value={localLinks.products}
                               onChange={(e) => setLocalLinks({...localLinks, products: e.target.value})}
                           />
                       </div>
                       <div>
                           <label className="flex items-center gap-2 font-bold text-sm mb-1 text-black">
                               <Link2 size={16} /> رابط ملف الفروع (Branches CSV)
                           </label>
                           <input 
                               type="text" 
                               placeholder="https://docs.google.com/.../pub?output=csv" 
                               className="input-field font-mono text-xs"
                               value={localLinks.branches}
                               onChange={(e) => setLocalLinks({...localLinks, branches: e.target.value})}
                           />
                       </div>
                       <div>
                           <label className="flex items-center gap-2 font-bold text-sm mb-1 text-black">
                               <Link2 size={16} /> رابط ملف المخزون (Stock CSV)
                           </label>
                           <input 
                               type="text" 
                               placeholder="https://docs.google.com/.../pub?output=csv" 
                               className="input-field font-mono text-xs"
                               value={localLinks.stock}
                               onChange={(e) => setLocalLinks({...localLinks, stock: e.target.value})}
                           />
                       </div>

                       <button onClick={handleSaveLinks} className="w-full bg-green-600 text-white py-3 rounded-lg font-bold hover:bg-green-700 shadow-md flex justify-center gap-2">
                           <Save size={18} />
                           حفظ الروابط وتفعيل التحديث التلقائي
                       </button>
                   </div>
               </div>

               {/* Instructions */}
               <div className="bg-blue-50 p-6 rounded-lg border border-blue-200">
                   <h4 className="font-bold text-blue-900 mb-4 flex items-center gap-2">
                       <Info size={20} />
                       كيفية استخراج الرابط الصحيح؟
                   </h4>
                   <ol className="list-decimal list-inside text-sm text-blue-800 space-y-2 leading-relaxed">
                       <li>افتح ملف Google Sheet الخاص بك.</li>
                       <li>تأكد من أن الصف الأول يحتوي على العناوين الصحيحة (كما هو موضح أدناه).</li>
                       <li>اضغط على قائمة <strong>File (ملف)</strong>.</li>
                       <li>اختر <strong>Share (مشاركة)</strong> ثم <strong>Publish to web (نشر على الويب)</strong>.</li>
                       <li>في النافذة المنبثقة، اختر <strong>Sheet 1</strong> (أو اسم الورقة) بدلاً من "Entire Document".</li>
                       <li>غير الصيغة من "Web page" إلى <strong>Comma-separated values (.csv)</strong>.</li>
                       <li>اضغط Publish وانسخ الرابط الناتج وضعه هنا.</li>
                   </ol>

                   <div className="mt-6 space-y-2">
                       <h5 className="font-bold text-blue-900 text-xs">ترتيب الأعمدة المطلوب (Headers):</h5>
                       <div className="text-[10px] font-mono bg-white p-2 rounded border border-blue-100 text-gray-600">
                           <span className="block mb-1"><strong className="text-black">Products:</strong> Code, Name, Barcode, isFridge(TRUE/FALSE)</span>
                           <span className="block mb-1"><strong className="text-black">Branches:</strong> ID, Name, Address, Lat, Lng</span>
                           <span className="block"><strong className="text-black">Stock:</strong> BranchID, ProductCode, Quantity</span>
                       </div>
                   </div>
               </div>
           </div>
        </div>
      )}

      {/* Styles Injection for this component */}
      <style>{`
        .input-field {
            width: 100%;
            padding: 0.75rem;
            border: 1px solid #d1d5db;
            border-radius: 0.5rem;
            outline: none;
            transition: ring 0.2s;
            color: #000;
            background-color: #fff;
        }
        .input-field:focus {
            ring: 2px;
            border-color: #f97316;
            --tw-ring-color: #f97316;
        }
        .btn-primary {
            background-color: #000;
            color: white;
            padding: 0.75rem;
            border-radius: 0.5rem;
            font-weight: bold;
            transition: background 0.2s;
        }
        .btn-primary:hover {
            background-color: #333;
        }
      `}</style>
    </div>
  );
};

const TabButton: React.FC<{ id: string, label: string, icon: React.ReactNode, active: string, set: (id: any) => void }> = ({ id, label, icon, active, set }) => (
    <button 
        onClick={() => set(id)}
        className={`flex-1 flex items-center justify-center gap-2 py-3 m-1 rounded-md transition font-semibold text-sm
            ${active === id ? 'bg-black text-white shadow-md' : 'text-gray-700 hover:bg-gray-100'}`}
    >
        {icon}
        <span className="hidden md:inline">{label}</span>
    </button>
);

const StatCard: React.FC<{ title: string; value: number; color: string }> = ({ title, value, color }) => (
  <div className="bg-white p-4 rounded-lg shadow-sm border-r-4 border-gray-200">
    <p className="text-gray-900 text-xs font-bold">{title}</p>
    <div className="flex items-center justify-between mt-1">
        <p className="text-2xl font-black text-black">{value}</p>
        <div className={`w-3 h-3 rounded-full ${color}`}></div>
    </div>
  </div>
);

export default AdminDashboard;
