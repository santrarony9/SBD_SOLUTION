'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { safeLocalStorage } from '@/lib/storage';

type Currency = 'INR' | 'USD' | 'AED' | 'GBP' | 'EUR';

interface CurrencyContextType {
    currency: Currency;
    setCurrency: (currency: Currency) => void;
    exchangeRates: Record<Currency, number>;
    formatPrice: (amount: number) => string;
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

// Baseline: 1 INR = X of other currencies (simplified rates)
// Realistically, these would be fetched from an API or manageable via Admin
const exchangeRates: Record<Currency, number> = {
    INR: 1,
    USD: 0.012,    // 1 INR ≈ 0.012 USD
    AED: 0.044,    // 1 INR ≈ 0.044 AED
    GBP: 0.0095,   // 1 INR ≈ 0.0095 GBP
    EUR: 0.011     // 1 INR ≈ 0.011 EUR
};

const currencySymbols: Record<Currency, string> = {
    INR: '₹',
    USD: '$',
    AED: 'dh',
    GBP: '£',
    EUR: '€'
};

const currencyLocales: Record<Currency, string> = {
    INR: 'en-IN',
    USD: 'en-US',
    AED: 'en-AE',
    GBP: 'en-GB',
    EUR: 'de-DE'
};

export function CurrencyProvider({ children }: { children: ReactNode }) {
    const [currency, setCurrencyState] = useState<Currency>('INR');
    const [isMounted, setIsMounted] = useState(false);

    useEffect(() => {
        setIsMounted(true);
        const storedCurrency = safeLocalStorage.getItem('currency') as Currency;
        if (storedCurrency && exchangeRates[storedCurrency]) {
            setCurrencyState(storedCurrency);
        }
    }, []);

    const setCurrency = (newCurrency: Currency) => {
        setCurrencyState(newCurrency);
        safeLocalStorage.setItem('currency', newCurrency);
    };

    const formatPrice = (amount: number) => {
        const safeAmount = Number(amount);
        const validAmount = Number.isFinite(safeAmount) ? safeAmount : 0;

        // Before mount, render in default 'INR' so SSR and initial hydration match without blank prices
        const activeCurrency = isMounted ? currency : 'INR';
        const rate = exchangeRates[activeCurrency];
        const convertedAmount = validAmount * rate;

        const symbol = currencySymbols[activeCurrency];
        const locale = currencyLocales[activeCurrency];

        // Decimals for USD/EUR/GBP/AED, no decimals for INR (standard luxury practice)
        const decimals = activeCurrency === 'INR' ? 0 : 2;

        const formattedAmount = convertedAmount.toLocaleString(locale, {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        });

        if (activeCurrency === 'AED') {
            return `${formattedAmount} ${symbol}`;
        }

        return `${symbol}${formattedAmount}`;
    };

    return (
        <CurrencyContext.Provider value={{ currency, setCurrency, exchangeRates, formatPrice }}>
            {children}
        </CurrencyContext.Provider>
    );
}

export const useCurrency = () => {
    const context = useContext(CurrencyContext);
    if (context === undefined) {
        throw new Error('useCurrency must be used within a CurrencyProvider');
    }
    return context;
};
