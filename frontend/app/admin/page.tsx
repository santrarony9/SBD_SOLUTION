'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PiLayout, PiGear, PiCube, PiScroll, PiSignOut, PiArrowLeft, PiPresentationChart, PiChartLineUp, PiAddressBook, PiShoppingCart, PiTerminalWindow, PiImage, PiSparkle } from "react-icons/pi";
import { useAuth } from '@/context/AuthContext';
import { fetchAPI } from '@/lib/api';
import AdminGuard from '@/components/AdminGuard';
import AdminProductList from '@/components/AdminProductList';
import AdminOrderList from '@/components/AdminOrderList';
import AdminAddProduct from '@/components/AdminAddProduct';
import AdminDashboardOverview from '@/components/AdminDashboardOverview';
import AdminCMS from '@/components/AdminCMS';
import AdminTeamManager from '@/components/AdminTeamManager';
import AdminGallery from '@/components/AdminGallery';
import AdminFestiveControl from '@/components/AdminFestiveControl';
import LogViewer from '@/components/LogViewer';


export default function AdminDashboard() {
    const [activeTab, setActiveTab] = useState('overview');
    const [refreshTrigger, setRefreshTrigger] = useState(0);
    const { user, logout } = useAuth();

    const [goldRates, setGoldRates] = useState<any[]>([]);
    const [diamondRates, setDiamondRates] = useState<any[]>([]);
    const [charges, setCharges] = useState<any[]>([]);
    const [makingChargeTiers, setMakingChargeTiers] = useState<any[]>([
        { id: '0_1g', label: '0g to 1g', type: 'FLAT', amount: 0 },
        { id: '1_2g', label: '1g to 2g', type: 'FLAT', amount: 0 },
        { id: '2_3g', label: '2g to 3g', type: 'FLAT', amount: 0 },
        { id: '3g_plus', label: '3g and Above', type: 'FLAT', amount: 0 }
    ]);
    const [isLoading, setIsLoading] = useState(true);
    const [status, setStatus] = useState<{ message: string, type: 'success' | 'error' } | null>(null);
    const [customPurities, setCustomPurities] = useState<number[]>([]);
    const [customClarities, setCustomClarities] = useState<string[]>([]);
    const [customColors, setCustomColors] = useState<string[]>([]);
    const [catalogProducts, setCatalogProducts] = useState<any[]>([]);

    // Product Modal State
    const [isProductModalOpen, setIsProductModalOpen] = useState(false);
    const [editingProduct, setEditingProduct] = useState<any>(null);
    const [showLogs, setShowLogs] = useState(false);

    useEffect(() => {
        if (status) {
            const timer = setTimeout(() => setStatus(null), 3000);
            return () => clearTimeout(timer);
        }
    }, [status]);

    const loadMasters = async () => {
        try {
            const [gold, diamond, allCharges, storedTiers, prods] = await Promise.all([
                fetchAPI('/masters/gold'),
                fetchAPI('/masters/diamond'),
                fetchAPI('/masters/charges'),
                fetchAPI('/store/settings/making_charge_tiers'),
                fetchAPI('/products').catch(() => [])
            ]);
            setGoldRates(gold || []);
            setDiamondRates(diamond || []);
            setCharges(allCharges || []);
            if (Array.isArray(prods)) {
                setCatalogProducts(prods);
            }

            if (storedTiers?.value) {
                try {
                    setMakingChargeTiers(storedTiers.value);
                } catch (e) { }
            }
        } catch (error) {
            console.error("Failed to load masters", error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadMasters();
    }, []);

    const updateGoldRate = async (purity: number, price: number, previousPrice: number = 0) => {
        if (!Number.isFinite(price) || price === previousPrice) return;
        try {
            await fetchAPI(`/masters/gold/${purity}`, {
                method: 'PUT',
                body: JSON.stringify({ price })
            });
            setStatus({ message: `Gold ${purity}K Updated!`, type: 'success' });
            loadMasters();
        } catch (error) {
            setStatus({ message: 'Update Failed', type: 'error' });
        }
    };

    const updateDiamondPrice = async (color: string, clarity: string, price: number, previousPrice: number = 0) => {
        if (!Number.isFinite(price) || price === previousPrice) return;
        try {
            await fetchAPI(`/masters/diamond/${color}/${clarity}`, {
                method: 'PUT',
                body: JSON.stringify({ price })
            });
            setStatus({ message: `Diamond ${color} ${clarity} Updated!`, type: 'success' });
            loadMasters();
        } catch (error) {
            setStatus({ message: 'Update Failed', type: 'error' });
        }
    };

    const updateCharge = async (name: string, data: any) => {
        try {
            await fetchAPI(`/masters/charges/${name}`, {
                method: 'PUT',
                body: JSON.stringify(data)
            });
            setStatus({ message: `${name} Updated!`, type: 'success' });
            loadMasters();
        } catch (error) {
            setStatus({ message: 'Update Failed', type: 'error' });
        }
    };

    const saveMakingChargeTiers = async (updatedTiers: any[]) => {
        try {
            await fetchAPI(`/store/settings`, {
                method: 'POST',
                body: JSON.stringify({ key: 'making_charge_tiers', value: updatedTiers })
            });
            setStatus({ message: `Making Charge Tiers Saved!`, type: 'success' });
            setMakingChargeTiers(updatedTiers);
        } catch (error) {
            setStatus({ message: 'Update Failed', type: 'error' });
        }
    };

    const updateSingleMakingChargeTier = (id: string, updates: any) => {
        const newTiers = makingChargeTiers.map(t => t.id === id ? { ...t, ...updates } : t);
        setMakingChargeTiers(newTiers);
    };

    const allPurities = Array.from(new Set([9, 14, 16, 18, 22, 24, ...goldRates.map(r => r.purity), ...customPurities])).sort((a, b) => a - b);
    const allClarities = Array.from(new Set(['VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2', 'I1', ...diamondRates.map(r => r.clarity), ...customClarities]));
    const allColors = Array.from(new Set(['EF', 'FG', 'GH', 'HI', 'IJ', ...diamondRates.map(r => r.color), ...customColors])).sort();

    // Compute which product color+clarity and gold purity combinations are currently missing a live rate (> 0)
    const resolveRateForCombo = (color: string, clarity: string) => {
        const col = (color || 'EF').trim().toUpperCase();
        const cl = (clarity || '').trim().toUpperCase();
        const fallbacks = [cl];
        if (cl.startsWith('VVS')) fallbacks.push('VVS');
        else if (cl.startsWith('VS')) fallbacks.push('VS', 'VS-SI', 'VSSI');
        else if (cl.startsWith('SI')) fallbacks.push('SI', 'VS-SI', 'VSSI');

        for (const f of fallbacks) {
            const match = diamondRates.find(
                r => (r.color || 'EF').trim().toUpperCase() === col && (r.clarity || '').trim().toUpperCase() === f && r.pricePerCarat > 0
            );
            if (match) return match.pricePerCarat;
        }
        return 0;
    };

    const missingDiamondMap = new Map<string, { color: string; clarity: string; count: number }>();
    const missingGoldSet = new Set<number>();
    catalogProducts.forEach((p: any) => {
        if ((p.goldWeight || 0) > 0) {
            const gRate = goldRates.find(r => r.purity === p.goldPurity)?.pricePer10g || 0;
            if (gRate <= 0) missingGoldSet.add(p.goldPurity);
        }
        if ((p.diamondCarat || 0) > 0 && p.diamondClarity) {
            const col = (p.diamondColor || 'EF').trim().toUpperCase();
            const cl = p.diamondClarity.trim().toUpperCase();
            if (resolveRateForCombo(col, cl) <= 0) {
                const key = `${col}_${cl}`;
                const existing = missingDiamondMap.get(key);
                missingDiamondMap.set(key, { color: col, clarity: cl, count: (existing?.count || 0) + 1 });
            }
        }
    });
    const missingDiamondCombos = Array.from(missingDiamondMap.values()).sort((a, b) => b.count - a.count);

    return (
        <AdminGuard>
            {showLogs && <LogViewer onClose={() => setShowLogs(false)} />}
            <div className="min-h-screen bg-gray-50 flex">
                {/* Sidebar */}
                <aside className="w-72 bg-brand-navy text-white h-screen sticky top-0 left-0 p-8 hidden md:flex flex-col border-r border-brand-gold/10">
                    <div className="mb-12">
                        <h2 className="text-2xl font-bold font-serif tracking-widest text-white">SPARK BLUE</h2>
                        <span className="text-[0.6rem] uppercase tracking-[0.4em] text-brand-gold ml-1">Administration</span>
                    </div>

                    <nav className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
                        <ul className="space-y-2 text-sm">
                            <SidebarLink
                                active={activeTab === 'overview'}
                                onClick={() => setActiveTab('overview')}
                                icon={<PiPresentationChart className="w-5 h-5" />}
                                label="Pulse Overview"
                            />
                            <SidebarLink
                                active={activeTab === 'cms'}
                                onClick={() => setActiveTab('cms')}
                                icon={<PiLayout className="w-5 h-5" />}
                                label="Home UI Editor"
                            />
                            <SidebarLink
                                active={activeTab === 'masters'}
                                onClick={() => setActiveTab('masters')}
                                icon={<PiGear className="w-5 h-5" />}
                                label="Rates & Masters"
                            />
                            <SidebarLink
                                active={activeTab === 'gallery'}
                                onClick={() => setActiveTab('gallery')}
                                icon={<PiImage className="w-5 h-5" />}
                                label="Gallery & Top Picks"
                            />
                            <SidebarLink
                                active={activeTab === 'festive'}
                                onClick={() => setActiveTab('festive')}
                                icon={<PiSparkle className="w-5 h-5" />}
                                label="Festive Mode"
                            />
                            <SidebarLink
                                active={activeTab === 'products'}
                                onClick={() => setActiveTab('products')}
                                icon={<PiCube className="w-5 h-5" />}
                                label="Inventory"
                            />
                            <SidebarLink
                                active={activeTab === 'orders'}
                                onClick={() => setActiveTab('orders')}
                                icon={<PiScroll className="w-5 h-5" />}
                                label="Order Console"
                            />

                            <div className="pt-6 pb-2">
                                <span className="text-[10px] uppercase tracking-widest text-gray-500 font-bold">Extended Modules</span>
                            </div>

                            <SidebarLink icon={<PiArrowLeft className="w-5 h-5" />} label="Affiliate Center" href="/admin/marketing" />
                            <SidebarLink icon={<PiChartLineUp className="w-5 h-5" />} label="Supply Chain" href="/admin/inventory" />
                            {(user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') && (
                                <SidebarLink
                                    active={activeTab === 'team'}
                                    onClick={() => setActiveTab('team')}
                                    icon={<PiAddressBook className="w-5 h-5" />}
                                    label="Team Access"
                                />
                            )}

                            <SidebarLink
                                icon={<PiShoppingCart className="w-5 h-5" />}
                                label="Live Pulse"
                                href="/admin/carts"
                                suffix={<span className="ml-2 w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse"></span>}
                            />
                        </ul>
                    </nav>

                    {/* Bottom Actions */}
                    <div className="pt-8 border-t border-white/5 space-y-4">
                        <button
                            onClick={() => setShowLogs(true)}
                            className="flex items-center gap-3 text-gray-300 hover:text-brand-gold transition-colors text-xs font-bold uppercase tracking-widest w-full text-left"
                        >
                            <PiTerminalWindow className="w-4 h-4" />
                            System Diagnostics
                        </button>
                        <Link href="/" className="flex items-center gap-3 text-gray-300 hover:text-brand-gold transition-colors text-xs font-bold uppercase tracking-widest">
                            <PiArrowLeft className="w-4 h-4" />
                            Return to Site
                        </Link>
                        <button
                            onClick={logout}
                            className="flex items-center gap-3 text-red-500 hover:text-red-400 transition-colors text-xs font-bold uppercase tracking-widest w-full text-left"
                        >
                            <PiSignOut className="w-4 h-4" />
                            Logout Security
                        </button>
                    </div>
                </aside>

                {/* Main Content */}
                <main className="flex-1 p-8 md:p-16 overflow-y-auto">
                    <header className="mb-12 flex justify-between items-start">
                        <div>
                            <span className="text-[10px] text-brand-gold tracking-[0.3em] uppercase font-bold mb-2 block">Control Center</span>
                            {/* FORCE_REBUILD_2026_08_29_18_45 */}
                            <h1 className="text-5xl font-serif text-brand-navy">
                                {activeTab === 'overview' ? 'Business Pulse' :
                                    activeTab === 'cms' ? 'Home UI Editor' :
                                        activeTab === 'team' ? 'Team Access' :
                                            activeTab === 'masters' ? 'Master Config' :
                                                activeTab === 'gallery' ? 'Visual Merchandising' :
                                                    activeTab === 'festive' ? 'Festive Experience' :
                                                        activeTab === 'products' ? 'Collection' : 'Order Console'}
                            </h1>
                        </div>
                    </header>

                    {activeTab === 'overview' && <AdminDashboardOverview />}
                    {activeTab === 'cms' && <AdminCMS />}
                    {activeTab === 'team' && <AdminTeamManager />}
                    {activeTab === 'gallery' && <AdminGallery />}
                    {activeTab === 'festive' && <AdminFestiveControl />}

                    {activeTab === 'masters' && (
                        <div className="space-y-12 max-w-6xl animate-fade-in relative">
                            {/* Status Notification */}
                            {status && (
                                <div className={`fixed top-8 right-8 z-[100] px-6 py-4 rounded shadow-2xl border flex items-center gap-3 transition-all transform animate-slide-up ${status.type === 'success' ? 'bg-white border-green-100 text-green-800' : 'bg-red-50 border-red-100 text-red-800'}`}>
                                    <div className={`w-2 h-2 rounded-full ${status.type === 'success' ? 'bg-green-500' : 'bg-red-500'} animate-pulse`} />
                                    <span className="text-sm font-bold tracking-wide">{status.message}</span>
                                </div>
                            )}

                            {/* Precious Metals & Stones Masters */}
                            {(missingDiamondCombos.length > 0 || missingGoldSet.size > 0) && (
                                <div className="bg-amber-50 border border-amber-200 rounded-lg p-5 shadow-sm">
                                    <p className="text-xs font-bold uppercase tracking-widest text-amber-800 mb-2">
                                        Action Needed: Missing Rates Affecting Active Products
                                    </p>
                                    {missingGoldSet.size > 0 && (
                                        <p className="text-xs text-amber-900 mb-1">
                                            Missing Gold Purity rates: <span className="font-mono font-bold">{Array.from(missingGoldSet).map(p => `${p}K`).join(', ')}</span>
                                        </p>
                                    )}
                                    {missingDiamondCombos.length > 0 && (
                                        <p className="text-xs text-amber-900">
                                            Missing Diamond Color &amp; Clarity cells (highlighted in amber below):{' '}
                                            <span className="font-mono font-bold">
                                                {missingDiamondCombos.map(c => `${c.color} ${c.clarity} (${c.count})`).join(', ')}
                                            </span>
                                        </p>
                                    )}
                                    <p className="text-[11px] text-amber-700 mt-2">
                                        Tip: Type a rate and press Enter or click outside the cell to save. Products use the exact color &amp; clarity shown above (or a combined grade like VS-SI for VS1/VS2/SI1/SI2).
                                    </p>
                                </div>
                            )}

                            <div className="bg-white rounded-lg shadow-lg border border-brand-gold/10 overflow-hidden ring-1 ring-black/5">
                                <div className="p-6 bg-brand-navy flex justify-between items-center text-white">
                                    <h3 className="font-serif text-xl">Precious Metal & Stone Value</h3>
                                    <span className="text-[10px] bg-brand-gold text-brand-navy px-3 py-1 rounded-full uppercase tracking-widest font-bold">Live Rates</span>
                                </div>
                                <div className="grid grid-cols-1 gap-0 divide-y divide-gray-100">
                                    {/* Gold Sub-table */}
                                    <div className="p-0">
                                        <table className="w-full text-sm">
                                            <thead>
                                                <tr className="text-left text-[10px] text-gray-500 uppercase tracking-wider font-bold border-b border-gray-200 bg-gray-50">
                                                    <th className="px-6 py-3">Gold Purity</th>
                                                    <th className="px-6 py-3 text-right">Price per 10g</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-50">
                                                {allPurities.map((purity) => {
                                                    const rate = goldRates.find(r => r.purity === purity);
                                                    return (
                                                        <tr key={purity} className="group hover:bg-brand-cream/30 transition-colors">
                                                            <td className="px-6 py-4 font-bold text-brand-navy bg-white w-1/2">{purity}K Gold</td>
                                                            <td className="px-6 py-4 text-right bg-white w-1/2">
                                                                <div className="flex items-center justify-end gap-2 group-hover:scale-105 transition-transform origin-right">
                                                                    <span className="text-gray-400 text-xs font-light">₹</span>
                                                                    <input
                                                                        key={`${purity}-${rate?.pricePer10g ?? 0}`}
                                                                        type="number"
                                                                        className={`w-32 rounded px-2 py-1 text-right focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-all font-mono font-bold text-brand-charcoal ${missingGoldSet.has(purity) ? 'bg-amber-50 border-2 border-amber-400' : 'bg-gray-50 border border-gray-200'} ${(user?.role !== 'ADMIN' && user?.role !== 'SUPER_ADMIN' && user?.role !== 'PRICE_MANAGER') ? 'opacity-50 cursor-not-allowed' : ''
                                                                            }`}
                                                                        defaultValue={rate?.pricePer10g || 0}
                                                                        disabled={user?.role !== 'ADMIN' && user?.role !== 'SUPER_ADMIN' && user?.role !== 'PRICE_MANAGER'}
                                                                        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                                                                        onBlur={(e) => updateGoldRate(purity, Number(e.target.value), rate?.pricePer10g || 0)}
                                                                    />
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                                <tr>
                                                    <td colSpan={2} className="px-6 py-3 bg-gray-50 text-center">
                                                        <button 
                                                            onClick={() => {
                                                                const val = prompt('Enter new Gold Karat (e.g., 20)');
                                                                if (val && !isNaN(Number(val))) setCustomPurities([...customPurities, Number(val)]);
                                                            }}
                                                            className="text-xs text-brand-gold font-bold uppercase tracking-widest hover:text-brand-navy transition-colors">
                                                            + Add New Purity
                                                        </button>
                                                    </td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                    {/* Diamond Sub-table */}
                                    <div className="p-0 overflow-x-auto">
                                        <table className="w-full text-sm">
                                            <thead>
                                                <tr className="text-left text-[10px] text-gray-500 uppercase tracking-wider font-bold border-b border-gray-200 bg-gray-50">
                                                    <th className="px-6 py-3">Clarity \ Color</th>
                                                    {allColors.map(color => (
                                                        <th key={color} className="px-6 py-3 text-right">{color}</th>
                                                    ))}
                                                    <th className="px-6 py-3 text-right">
                                                        <button 
                                                            onClick={() => {
                                                                const val = prompt('Enter new Diamond Color (e.g., D-E)');
                                                                if (val) setCustomColors([...customColors, val]);
                                                            }}
                                                            className="text-[10px] text-brand-gold font-bold hover:text-brand-navy transition-colors">
                                                            + Color
                                                        </button>
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-50">
                                                {allClarities.map((clarity) => {
                                                    return (
                                                        <tr key={clarity} className="group hover:bg-brand-cream/30 transition-colors">
                                                            <td className="px-6 py-4 font-bold text-brand-navy bg-white">{clarity}</td>
                                                            {allColors.map((color) => {
                                                                const rate = diamondRates.find(r => (r.clarity || '').trim().toUpperCase() === clarity.trim().toUpperCase() && (r.color || 'EF').trim().toUpperCase() === color.trim().toUpperCase());
                                                                const isMissingNeeded = missingDiamondMap.has(`${color.trim().toUpperCase()}_${clarity.trim().toUpperCase()}`);
                                                                return (
                                                                    <td key={color} className="px-2 py-4 text-right bg-white min-w-[100px]">
                                                                        <div className="flex items-center justify-end gap-1 group-hover:scale-105 transition-transform">
                                                                            <span className="text-gray-400 text-[10px] font-light">₹</span>
                                                                            <input
                                                                                key={`${color}-${clarity}-${rate?.pricePerCarat ?? 0}`}
                                                                                type="number"
                                                                                className={`w-20 rounded px-1 py-1 text-right focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-all font-mono font-bold text-brand-charcoal text-xs ${isMissingNeeded ? 'bg-amber-50 border-2 border-amber-400' : 'bg-gray-50 border border-gray-200'} ${(user?.role !== 'ADMIN' && user?.role !== 'SUPER_ADMIN' && user?.role !== 'PRICE_MANAGER') ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                                                defaultValue={rate?.pricePerCarat || 0}
                                                                                disabled={user?.role !== 'ADMIN' && user?.role !== 'SUPER_ADMIN' && user?.role !== 'PRICE_MANAGER'}
                                                                                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                                                                                onBlur={(e) => updateDiamondPrice(color, clarity, Number(e.target.value), rate?.pricePerCarat || 0)}
                                                                            />
                                                                        </div>
                                                                    </td>
                                                                )
                                                            })}
                                                            <td className="bg-white"></td>
                                                        </tr>
                                                    );
                                                })}
                                                <tr>
                                                    <td colSpan={allColors.length + 2} className="px-6 py-3 bg-gray-50 text-left">
                                                        <button 
                                                            onClick={() => {
                                                                const val = prompt('Enter new Diamond Clarity (e.g., IF)');
                                                                if (val) setCustomClarities([...customClarities, val]);
                                                            }}
                                                            className="text-xs text-brand-gold font-bold uppercase tracking-widest hover:text-brand-navy transition-colors">
                                                            + Add New Clarity
                                                        </button>
                                                    </td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>

                            {/* Operational Charges Master */}
                            <div className="bg-white rounded-lg shadow-lg border border-brand-gold/10 overflow-hidden ring-1 ring-black/5">
                                <div className="p-6 bg-brand-navy flex justify-between items-center text-white">
                                    <h3 className="font-serif text-xl">Operational Master</h3>
                                    <span className="text-[10px] bg-white/20 px-3 py-1 rounded-full uppercase tracking-widest font-bold">Business Calculations</span>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="bg-gray-50 text-[10px] text-gray-500 uppercase tracking-wider font-bold border-b border-gray-200">
                                                <th className="px-6 py-4 text-left whitespace-nowrap">Charge Component</th>
                                                <th className="px-6 py-4 text-left whitespace-nowrap">Type</th>
                                                <th className="px-6 py-4 text-left whitespace-nowrap">Frequency / Application</th>
                                                <th className="px-6 py-4 text-right whitespace-nowrap">Value (₹/%)</th>
                                                <th className="px-6 py-4 text-center whitespace-nowrap">Status</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {['Other Charge'].map((chargeName) => {
                                                const charge = charges.find(c => c.name === chargeName);
                                                return (
                                                    <tr key={chargeName} className="hover:bg-brand-cream/30 transition-colors">
                                                        <td className="px-6 py-4">
                                                            <span className="font-bold text-brand-navy text-base">{chargeName}</span>
                                                            <p className="text-[10px] text-gray-400 mt-0.5 uppercase tracking-wide">Hidden from public breakdown</p>
                                                        </td>
                                                        <td className="px-6 py-4 text-xs font-mono uppercase text-brand-gold font-bold">
                                                            {charge?.type || 'FLAT'}
                                                        </td>
                                                        <td className="px-6 py-4">
                                                            <select
                                                                key={`${chargeName}-type-${charge?.type || 'FLAT'}`}
                                                                className="bg-white border border-gray-200 rounded px-3 py-1.5 focus:border-brand-gold outline-none text-xs w-full transition-all text-brand-charcoal disabled:opacity-50"
                                                                defaultValue={charge?.type || 'FLAT'}
                                                                onChange={(e) => updateCharge(chargeName, { type: e.target.value })}
                                                                disabled={user?.role !== 'ADMIN' && user?.role !== 'SUPER_ADMIN' && user?.role !== 'PRICE_MANAGER'}
                                                            >
                                                                <option value="FLAT">Flat Amount</option>
                                                                <option value="PERCENTAGE">Percentage (%)</option>
                                                            </select>
                                                        </td>
                                                        <td className="px-6 py-4 text-right">
                                                            <div className="inline-flex items-center gap-2">
                                                                <input
                                                                    key={`${chargeName}-amount-${charge?.amount ?? 0}`}
                                                                    type="number"
                                                                    className="w-24 bg-white border border-gray-200 rounded px-3 py-1.5 text-right outline-none font-mono font-bold text-brand-charcoal focus:border-brand-gold focus:ring-1 focus:ring-brand-gold transition-all disabled:opacity-50"
                                                                    defaultValue={charge?.amount || 0}
                                                                    disabled={user?.role !== 'ADMIN' && user?.role !== 'SUPER_ADMIN' && user?.role !== 'PRICE_MANAGER'}
                                                                    onBlur={(e) => updateCharge(chargeName, { amount: Number(e.target.value) })}
                                                                />
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4 text-center">
                                                            <button
                                                                onClick={() => updateCharge(chargeName, { isActive: !charge?.isActive })}
                                                                disabled={user?.role !== 'ADMIN' && user?.role !== 'SUPER_ADMIN' && user?.role !== 'PRICE_MANAGER'}
                                                                className={`px-4 py-1.5 rounded text-[10px] font-bold uppercase tracking-widest transition-all border ${charge?.isActive ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100' : 'bg-gray-50 text-gray-400 border-gray-200 hover:bg-gray-100'} disabled:opacity-50 disabled:cursor-not-allowed`}
                                                            >
                                                                {charge?.isActive ? 'Active' : 'Disabled'}
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Tiered Making Charges Master */}
                            <div className="bg-white rounded-lg shadow-lg border border-brand-gold/10 overflow-hidden ring-1 ring-black/5">
                                <div className="p-6 bg-brand-navy flex justify-between items-center text-white border-b border-brand-gold/20">
                                    <div>
                                        <h3 className="font-serif text-xl flex items-center gap-2">
                                            Tiered Making Charges
                                            <span className="text-[10px] font-sans font-bold uppercase tracking-widest bg-brand-gold text-brand-navy px-2 py-0.5 rounded">Gold Weight</span>
                                        </h3>
                                        <p className="text-xs text-white/60 mt-1 font-light">Configure making charges dynamically based on the product's gold weight in grams.</p>
                                    </div>
                                    <button
                                        onClick={() => saveMakingChargeTiers(makingChargeTiers)}
                                        disabled={user?.role !== 'ADMIN' && user?.role !== 'SUPER_ADMIN' && user?.role !== 'PRICE_MANAGER'}
                                        className="bg-brand-gold hover:bg-yellow-500 text-brand-navy font-bold text-xs px-6 py-2 rounded shadow transition-colors disabled:opacity-50"
                                    >
                                        SAVE TIERS
                                    </button>
                                </div>
                                <div className="overflow-x-auto p-4 sm:p-6 bg-gray-50">
                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                                        {makingChargeTiers.map((tier) => (
                                            <div key={tier.id} className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                                                <div className="absolute top-0 left-0 w-1 h-full bg-brand-gold rounded-l-lg opacity-50 group-hover:opacity-100 transition-opacity"></div>
                                                <div className="flex justify-between items-start mb-4">
                                                    <h4 className="font-bold text-brand-navy text-lg">{tier.label}</h4>
                                                    <div className="bg-gray-100 text-gray-500 text-[10px] px-2 py-1 rounded font-mono font-bold">TIER</div>
                                                </div>

                                                <div className="space-y-4">
                                                    <div>
                                                        <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">Charge Type</label>
                                                        <select
                                                            className="w-full bg-gray-50 border border-gray-200 rounded px-3 py-2 text-sm focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-all"
                                                            value={tier.type}
                                                            onChange={(e) => updateSingleMakingChargeTier(tier.id, { type: e.target.value })}
                                                            disabled={user?.role !== 'ADMIN' && user?.role !== 'SUPER_ADMIN' && user?.role !== 'PRICE_MANAGER'}
                                                        >
                                                            <option value="FLAT">Flat Rate (₹)</option>
                                                            <option value="PER_GRAM">Per Gram (₹)</option>
                                                            <option value="PERCENTAGE">Percentage of Gold (%)</option>
                                                        </select>
                                                    </div>

                                                    <div>
                                                        <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">
                                                            {tier.type === 'FLAT' ? 'Flat Amount (₹)' : tier.type === 'PER_GRAM' ? 'Per Gram Rate (₹)' : 'Percentage Rate (%)'}
                                                        </label>
                                                        <div className="relative">
                                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-bold">
                                                                {tier.type === 'PERCENTAGE' ? '%' : '₹'}
                                                            </span>
                                                            <input
                                                                type="number"
                                                                className="w-full bg-white border border-gray-200 rounded py-2 pl-8 pr-3 text-brand-charcoal font-mono font-bold focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-all shadow-inner"
                                                                value={tier.amount}
                                                                onChange={(e) => updateSingleMakingChargeTier(tier.id, { amount: Number(e.target.value) })}
                                                                disabled={user?.role !== 'ADMIN' && user?.role !== 'SUPER_ADMIN' && user?.role !== 'PRICE_MANAGER'}
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'products' && (
                        <div className="max-w-5xl">
                            <div className="flex justify-between items-center mb-6">
                                <h3 className="font-serif text-2xl text-brand-navy">Product Management</h3>
                                <button
                                    className="text-sm text-brand-gold hover:underline font-bold uppercase tracking-wider"
                                    onClick={() => {
                                        setEditingProduct(null);
                                        setIsProductModalOpen(true);
                                    }}
                                >
                                    + Add New
                                </button>
                            </div>

                            <AdminAddProduct
                                isOpen={isProductModalOpen}
                                onClose={() => setIsProductModalOpen(false)}
                                onSuccess={() => setRefreshTrigger(prev => prev + 1)}
                                initialData={editingProduct}
                            />

                            <AdminProductList
                                refreshTrigger={refreshTrigger}
                                onEdit={(product) => {
                                    setEditingProduct(product);
                                    setIsProductModalOpen(true);
                                }}
                            />
                        </div>
                    )}

                    {activeTab === 'orders' && (
                        <div className="max-w-6xl">
                            <AdminOrderList refreshTrigger={refreshTrigger} />
                        </div>
                    )}
                </main>
            </div>
        </AdminGuard>
    );
}

function SidebarLink({ active, onClick, icon, label, href, suffix }: { active?: boolean, onClick?: () => void, icon: React.ReactNode, label: string, href?: string, suffix?: React.ReactNode }) {
    const content = (
        <>
            <span className={`${active ? 'text-brand-navy bg-brand-gold p-1 rounded-sm' : 'text-brand-gold'}`}>
                {icon}
            </span>
            <span className="flex-1">{label}</span>
            {suffix}
        </>
    );

    const baseClass = `flex items-center gap-3 px-4 py-3 rounded transition-all duration-300 cursor-pointer ${active ? 'bg-white/10 text-brand-gold font-bold border-l-2 border-brand-gold' : 'text-gray-300 hover:text-white hover:bg-white/5'}`;

    if (href) {
        return (
            <li>
                <Link href={href} className={baseClass}>
                    {content}
                </Link>
            </li>
        );
    }

    return (
        <li onClick={onClick} className={baseClass}>
            {content}
        </li>
    );
}

