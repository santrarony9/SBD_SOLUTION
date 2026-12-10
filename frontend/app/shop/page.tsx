'use client';

import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { fetchAPI } from '@/lib/api';
import ProductCard from '@/components/ProductCard';

// Define Interface for Product (matching backend response)
interface Product {
    id: string;
    name: string;
    slug: string;
    images: string[];
    goldPurity: number;
    diamondClarity: string;
    price?: number; // fallback
    pricing?: {     // backend structure
        finalPrice: number;
    };
    category?: string;
    tags?: string[];
    isYouthTarget?: boolean;
    createdAt?: string;
}

import { Suspense } from 'react';

function ShopContent() {
    const searchParams = useSearchParams();
    const initialCategory = searchParams.get('category');

    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [sortBy, setSortBy] = useState('newest'); // Default to Newest
    const [selectedCategories, setSelectedCategories] = useState<string[]>(initialCategory ? [initialCategory.toLowerCase()] : []);
    const [selectedMetals, setSelectedMetals] = useState<string[]>([]);
    const [selectedCollections, setSelectedCollections] = useState<string[]>([]);
    const [isFilterOpen, setIsFilterOpen] = useState(false); // Mobile Filter State

    const loadProducts = async () => {
        setLoading(true);
        setError('');
        try {
            const data = await fetchAPI('/products');
            setProducts(data);
        } catch (err: any) {
            console.error("Failed to load products", err);
            setError(`Failed to load products: ${err.message || 'Please try again later.'}`);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadProducts();
    }, []);

    // Update selected categories if URL param changes (e.g. from Home page link)
    useEffect(() => {
        const cat = searchParams.get('category');
        if (cat) {
            setSelectedCategories([cat.toLowerCase()]);
        }
    }, [searchParams]);

    const mapToCardProps = (p: Product) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        image: p.images && p.images.length > 0 ? p.images[0] : null,
        images: p.images || [],
        coverImage: (p as any).coverImage,
        price: p.pricing?.finalPrice || p.price || 0,
        category: p.category || `${p.goldPurity}K Gold`,
        goldPurity: p.goldPurity,
        goldWeight: (p as any).goldWeight,
        diamondCarat: (p as any).diamondCarat,
        diamondClarity: p.diamondClarity
    });

    const toggleCategory = (category: string) => {
        const lowerCat = category.toLowerCase();
        setSelectedCategories(prev =>
            prev.includes(lowerCat)
                ? prev.filter(c => c !== lowerCat)
                : [...prev, lowerCat]
        );
    };

    const toggleMetal = (metal: string) => {
        setSelectedMetals(prev =>
            prev.includes(metal)
                ? prev.filter(m => m !== metal)
                : [...prev, metal]
        );
    };

    const toggleCollection = (collection: string) => {
        setSelectedCollections(prev =>
            prev.includes(collection)
                ? prev.filter(c => c !== collection)
                : [...prev, collection]
        );
    };

    // Filter and Sort Logic combined
    const filteredAndSortedProducts = useMemo(() => {
        let result = [...products];

        if (selectedCategories.length > 0) {
            result = result.filter(p =>
                p.category && selectedCategories.some(cat =>
                    p.category?.toLowerCase() === cat // Exact match for reliable filtering
                )
            );
        }

        // Filter by Metal (Gold Purity or Tags for Platinum)
        if (selectedMetals.length > 0) {
            result = result.filter(p => {
                return selectedMetals.some(metal => {
                    if (metal === '9K Gold') return p.goldPurity === 9;
                    if (metal === '14K Gold') return p.goldPurity === 14;
                    if (metal === '16K Gold') return p.goldPurity === 16;
                    if (metal === '18K Gold') return p.goldPurity === 18;
                    if (metal === '22K Gold') return p.goldPurity === 22;
                    if (metal === 'Platinum') return p.tags?.some(t => t.toLowerCase().includes('platinum')) || p.name.toLowerCase().includes('platinum');
                    return false;
                });
            });
        }

        // Filter by Collection (Aura/Youth)
        if (selectedCollections.length > 0) {
            result = result.filter(p => {
                return selectedCollections.some(col => {
                    if (col === 'Aura Series') return p.isYouthTarget;
                    return false;
                });
            });
        }

        // Filter by Tag (from URL)
        const tagParam = searchParams.get('tag');
        if (tagParam) {
            result = result.filter(p => p.tags && p.tags.some(t => t.toLowerCase() === tagParam.toLowerCase()));
        }

        // Filter by Price (from URL)
        const minPrice = searchParams.get('minPrice') ? Number(searchParams.get('minPrice')) : null;
        const maxPrice = searchParams.get('maxPrice') ? Number(searchParams.get('maxPrice')) : null;

        if (minPrice !== null || maxPrice !== null) {
            result = result.filter(p => {
                const price = p.pricing?.finalPrice || p.price || 0;
                if (minPrice !== null && price < minPrice) return false;
                if (maxPrice !== null && price > maxPrice) return false;
                return true;
            });
        }

        // Filter by specific IDs (Curated Link)
        const idsParam = searchParams.get('ids');
        if (idsParam) {
            const targetIds = idsParam.split(',').map(id => id.trim());
            if (targetIds.length > 0) {
                result = result.filter(p => targetIds.includes(p.id));
            }
        }

        // Sort
        result.sort((a, b) => {
            const priceA = a.pricing?.finalPrice || a.price || 0;
            const priceB = b.pricing?.finalPrice || b.price || 0;

            if (sortBy === 'price-low') {
                return priceA - priceB;
            } else if (sortBy === 'price-high') {
                return priceB - priceA;
            } else if (sortBy === 'newest') {
                // Sort by createdAt desc
                return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
            }
            return 0; // Default
        });

        return result;
    }, [products, selectedCategories, selectedMetals, selectedCollections, sortBy, searchParams]);

    return (
        <div className="min-h-screen bg-brand-cream/50 pb-20">

            {/* Premium Hero Section - Full Width */}
            <div className="relative h-[40vh] min-h-[300px] flex items-center justify-center overflow-hidden mb-16 bg-brand-navy">
                {/* Abstract Background Elements */}
                <div className="absolute inset-0 opacity-20">
                    <div className="absolute top-0 left-0 w-[500px] h-[500px] bg-brand-gold/30 rounded-full blur-[100px] -translate-x-1/2 -translate-y-1/2"></div>
                    <div className="absolute bottom-0 right-0 w-[600px] h-[600px] bg-brand-gold/20 rounded-full blur-[120px] translate-x-1/3 translate-y-1/3"></div>
                </div>

                {/* Content */}
                <div className="relative z-10 text-center max-w-2xl px-6">
                    <span className="block text-brand-gold text-xs font-bold uppercase tracking-[0.3em] mb-4 animate-fade-in-up">
                        Discover Excellence
                    </span>
                    <h1 className="text-5xl md:text-6xl font-serif text-white mb-6 leading-tight animate-fade-in-up delay-100">
                        The Collection
                    </h1>
                    <p className="text-white/70 font-light text-sm md:text-base tracking-wide leading-relaxed animate-fade-in-up delay-200">
                        Curated masterpieces featuring the finest diamonds and precious metals, designed to transcend time.
                    </p>
                </div>
            </div>

            {/* Mobile Category Filter Grid (Visible only on mobile/tablet) */}
            <div className="md:hidden mb-6 px-4">
                <div className="flex flex-wrap gap-2 justify-center max-w-lg mx-auto">
                    {['Rings', 'Earrings', 'Necklaces', 'Bracelets', 'Bangles', 'Pendants', 'Nosepin'].map(cat => (
                        <button
                            key={cat}
                            onClick={() => toggleCategory(cat)}
                            className={`px-3 py-2 border rounded-full text-[10px] uppercase tracking-widest font-bold transition-colors ${selectedCategories.includes(cat.toLowerCase())
                                ? 'bg-brand-navy border-brand-navy text-white shadow-md'
                                : 'bg-white border-gray-200 text-gray-500'
                                }`}
                        >
                            {cat}
                        </button>
                    ))}
                </div>
            </div>

            {/* Content Container */}
            <div className="max-w-[1400px] mx-auto px-6 md:px-12 grid grid-cols-1 md:grid-cols-12 gap-12">

                {/* Sidebar Filters - Elegant & Sticky */}
                <div className="hidden md:block col-span-3">
                    <div className="sticky top-32 space-y-12 pr-8 border-r border-brand-charcoal/5">

                        {/* Filter Group */}
                        <div className="animate-fade-in delay-300">
                            <h3 className="font-serif text-lg text-brand-navy mb-6 flex items-center gap-3">
                                <span className="w-8 h-[1px] bg-brand-gold"></span>
                                Category
                            </h3>
                            <ul className="space-y-4">
                                {['Rings', 'Earrings', 'Necklaces', 'Bracelets', 'Bangles', 'Pendants', 'Nosepin'].map(cat => (
                                    <li key={cat}>
                                        <label className="group flex items-center cursor-pointer" onClick={() => toggleCategory(cat)}>
                                            <div className={`w-4 h-4 border transition-all duration-300 mr-3 flex items-center justify-center ${selectedCategories.includes(cat.toLowerCase()) ? 'bg-brand-navy border-brand-navy' : 'border-gray-300 group-hover:border-brand-gold'}`}>
                                                {selectedCategories.includes(cat.toLowerCase()) && (
                                                    <svg className="w-2.5 h-2.5 text-brand-gold" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                                    </svg>
                                                )}
                                            </div>
                                            <span className={`text-xs uppercase tracking-widest transition-colors duration-300 ${selectedCategories.includes(cat.toLowerCase()) ? 'text-brand-navy font-bold' : 'text-gray-500 group-hover:text-brand-navy'}`}>
                                                {cat}
                                            </span>
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="animate-fade-in delay-400">
                            <h3 className="font-serif text-lg text-brand-navy mb-6 flex items-center gap-3">
                                <span className="w-8 h-[1px] bg-brand-gold"></span>
                                Metal
                            </h3>
                            <ul className="space-y-4">
                                {['9K Gold', '14K Gold', '16K Gold', '18K Gold', '22K Gold', 'Platinum'].map(metal => (
                                    <li key={metal}>
                                        <label className="group flex items-center cursor-pointer" onClick={() => toggleMetal(metal)}>
                                            <div className={`w-4 h-4 border transition-all duration-300 mr-3 flex items-center justify-center ${selectedMetals.includes(metal) ? 'bg-brand-navy border-brand-navy' : 'border-gray-300 group-hover:border-brand-gold'}`}>
                                                {selectedMetals.includes(metal) && (
                                                    <svg className="w-2.5 h-2.5 text-brand-gold" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                                    </svg>
                                                )}
                                            </div>
                                            <span className={`text-xs uppercase tracking-widest transition-colors duration-300 ${selectedMetals.includes(metal) ? 'text-brand-navy font-bold' : 'text-gray-500 group-hover:text-brand-navy'}`}>
                                                {metal}
                                            </span>
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="animate-fade-in delay-500">
                            <h3 className="font-serif text-lg text-brand-navy mb-6 flex items-center gap-3">
                                <span className="w-8 h-[1px] bg-brand-gold"></span>
                                Collection
                            </h3>
                            <ul className="space-y-4">
                                {['Aura Series'].map(col => (
                                    <li key={col}>
                                        <label className="group flex items-center cursor-pointer" onClick={() => toggleCollection(col)}>
                                            <div className={`w-4 h-4 border transition-all duration-300 mr-3 flex items-center justify-center ${selectedCollections.includes(col) ? 'bg-brand-navy border-brand-navy' : 'border-gray-300 group-hover:border-brand-gold'}`}>
                                                {selectedCollections.includes(col) && (
                                                    <svg className="w-2.5 h-2.5 text-brand-gold" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                                    </svg>
                                                )}
                                            </div>
                                            <span className={`text-xs uppercase tracking-widest transition-colors duration-300 ${selectedCollections.includes(col) ? 'text-brand-navy font-bold' : 'text-gray-500 group-hover:text-brand-navy'}`}>
                                                {col}
                                            </span>
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </div>

                {/* Product Grid */}
                <div className="col-span-1 md:col-span-9">
                    {loading ? (
                        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-3 gap-y-8 md:gap-x-6 md:gap-y-12">
                            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                                <ProductSkeleton key={i} />
                            ))}
                        </div>
                    ) : error ? (
                        <div className="text-center py-20 text-red-500 font-light">
                            {error}
                        </div>
                    ) : (
                        <>
                            {/* Toolbar */}
                            <div className="flex flex-col sm:flex-row justify-between items-center mb-10 pb-6 border-b border-brand-charcoal/5">
                                <span className="text-xs font-serif italic text-gray-500 mb-4 sm:mb-0">
                                    Showing {filteredAndSortedProducts.length} masterpieces
                                </span>

                                <div className="flex items-center gap-4">
                                    <span className="text-[10px] uppercase font-bold text-brand-navy tracking-widest">Sort By:</span>
                                    <div className="relative">
                                        <select
                                            value={sortBy}
                                            onChange={(e) => setSortBy(e.target.value)}
                                            className="appearance-none bg-white border border-gray-200 px-4 py-2 pr-8 text-xs uppercase tracking-wider text-gray-600 focus:outline-none focus:border-brand-gold cursor-pointer min-w-[150px]"
                                        >
                                            <option value="featured">Featured</option>
                                            <option value="newest">Newest Arrivals</option>
                                            <option value="price-low">Price: Low to High</option>
                                            <option value="price-high">Price: High to Low</option>
                                        </select>
                                        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
                                            <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                            </svg>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Grid */}
                            {filteredAndSortedProducts.length > 0 ? (
                                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-3 gap-y-8 md:gap-x-6 md:gap-y-12">
                                    {filteredAndSortedProducts.map((product, index) => (
                                        <div key={product.id} className="animate-fade-in-up" style={{ animationDelay: `${index * 50}ms` }}>
                                            <ProductCard product={mapToCardProps(product)} />
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center py-32 text-center">
                                    <div className="text-6xl mb-4 text-gray-200 font-serif">?</div>
                                    <h3 className="text-xl font-serif text-brand-navy mb-2">No collections found</h3>
                                    <p className="text-sm text-gray-500 font-light">Try adjusting your filters to see more results.</p>
                                </div>
                            )}
                        </>
                    )}
                </div>

                {/* Mobile Filter & Sort Bar */}
                <div className="md:hidden fixed bottom-24 left-1/2 -translate-x-1/2 z-40 bg-brand-navy text-white rounded-full shadow-2xl px-6 py-3 flex items-center gap-6 border border-brand-gold/20">
                    <button
                        onClick={() => setIsFilterOpen(true)}
                        className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest"
                    >
                        <svg className="w-4 h-4 text-brand-gold" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" /></svg>
                        Filters
                    </button>
                    <div className="w-px h-4 bg-white/20"></div>
                    <div className="relative">
                        <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            className="bg-transparent text-xs font-bold uppercase tracking-widest focus:outline-none appearance-none pr-4"
                        >
                            <option value="featured" className="text-black">Sort: Featured</option>
                            <option value="newest" className="text-black">Sort: Newest</option>
                            <option value="price-low" className="text-black">Price: Low</option>
                            <option value="price-high" className="text-black">Price: High</option>
                        </select>
                    </div>
                </div>

                {/* Mobile Filter Drawer Overlay */}
                {isFilterOpen && (
                    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in">
                        <div className="w-full sm:w-[400px] h-[80vh] bg-white rounded-t-2xl sm:rounded-2xl p-6 overflow-y-auto animate-in slide-in-from-bottom-10 shadow-2xl">
                            <div className="flex justify-between items-center mb-8 border-b border-gray-100 pb-4">
                                <h3 className="text-xl font-serif text-brand-navy">Refine Selection</h3>
                                <button onClick={() => setIsFilterOpen(false)} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200">
                                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                </button>
                            </div>

                            <div className="space-y-8">
                                {/* Category Filter */}
                                <div>
                                    <h4 className="text-[10px] uppercase tracking-[0.2em] font-black text-brand-gold mb-6 border-b border-brand-gold/10 pb-2">Category</h4>
                                    <div className="grid grid-cols-2 gap-3">
                                        {['Rings', 'Earrings', 'Necklaces', 'Bracelets', 'Bangles', 'Pendants', 'Nosepin'].map(cat => (
                                            <button
                                                key={cat}
                                                onClick={() => toggleCategory(cat)}
                                                className={`px-4 py-3 text-[10px] uppercase tracking-widest font-bold border rounded-sm transition-all ${selectedCategories.includes(cat.toLowerCase()) ? 'bg-brand-navy border-brand-navy text-white shadow-lg' : 'bg-white border-gray-100 text-gray-500'}`}
                                            >
                                                {cat}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Metal Filter */}
                                <div>
                                    <h4 className="text-[10px] uppercase tracking-[0.2em] font-black text-brand-gold mb-6 border-b border-brand-gold/10 pb-2">Metal</h4>
                                    <div className="grid grid-cols-2 gap-3">
                                        {['9K Gold', '14K Gold', '16K Gold', '18K Gold', '22K Gold', 'Platinum'].map(metal => (
                                            <button
                                                key={metal}
                                                onClick={() => toggleMetal(metal)}
                                                className={`px-4 py-3 text-[10px] uppercase tracking-widest font-bold border rounded-sm transition-all ${selectedMetals.includes(metal) ? 'bg-brand-navy border-brand-navy text-white shadow-lg' : 'bg-white border-gray-100 text-gray-500'}`}
                                            >
                                                {metal}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Collection Filter */}
                                <div>
                                    <h4 className="text-[10px] uppercase tracking-[0.2em] font-black text-brand-gold mb-6 border-b border-brand-gold/10 pb-2">Collection</h4>
                                    <div className="grid grid-cols-2 gap-3">
                                        {['Aura Series'].map(col => (
                                            <button
                                                key={col}
                                                onClick={() => toggleCollection(col)}
                                                className={`px-4 py-3 text-[10px] uppercase tracking-widest font-bold border rounded-sm transition-all ${selectedCollections.includes(col) ? 'bg-brand-navy border-brand-navy text-white shadow-lg' : 'bg-white border-gray-100 text-gray-500'}`}
                                            >
                                                {col}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {(selectedCategories.length > 0 || selectedMetals.length > 0 || selectedCollections.length > 0) && (
                                    <button
                                        onClick={() => {
                                            setSelectedCategories([]);
                                            setSelectedMetals([]);
                                            setSelectedCollections([]);
                                        }}
                                        className="w-full py-4 text-[10px] uppercase tracking-[0.2em] font-black text-red-500 bg-red-50 border border-red-100"
                                    >
                                        Clear All Filters
                                    </button>
                                )}

                                <div className="mt-10 pt-6 border-t border-gray-100">
                                    <button
                                        onClick={() => setIsFilterOpen(false)}
                                        className="w-full bg-brand-navy text-white text-sm font-bold uppercase tracking-widest py-4 hover:bg-gold-gradient hover:text-brand-navy transition-all shadow-xl"
                                    >
                                        Show {filteredAndSortedProducts.length} Results
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

import SkeletonLoader, { ProductSkeleton, BannerSkeleton } from '@/components/SkeletonLoader';

function ShopSkeleton() {
    return (
        <div className="min-h-screen bg-brand-cream/50 pb-20">
            <div className="relative h-[40vh] min-h-[300px] mb-16 bg-brand-navy overflow-hidden">
                <BannerSkeleton />
            </div>

            <div className="max-w-[1400px] mx-auto px-6 md:px-12 grid grid-cols-1 md:grid-cols-12 gap-12">
                <div className="hidden md:block col-span-3 space-y-12">
                    <div className="space-y-4">
                        <SkeletonLoader variant="text" className="w-1/2 h-6" />
                        {[1, 2, 3, 4, 5].map(i => <SkeletonLoader key={i} variant="text" className="w-1/3 h-4" />)}
                    </div>
                </div>

                <div className="col-span-1 md:col-span-9">
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-3 gap-y-8 md:gap-x-6 md:gap-y-12">
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                            <ProductSkeleton key={i} />
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function ShopPage() {
    return (
        <Suspense fallback={<ShopSkeleton />}>
            <ShopContent />
        </Suspense>
    );
}
