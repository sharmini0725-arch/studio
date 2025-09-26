"use client";

import React, { useState, useEffect, useMemo, useCallback } from 'react';

// Firebase imports
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, onAuthStateChanged, type User } from 'firebase/auth';
import { getFirestore, collection, onSnapshot, addDoc, serverTimestamp, type DocumentData, type Firestore } from 'firebase/firestore';

// ShadCN UI component imports
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";

// Lucide icon imports
import { PlusCircle, Plus, Minus, ShoppingCart, Utensils, LoaderCircle } from 'lucide-react';

// AI Flow import
import { validateOrderId } from '@/ai/flows/validate-order-id';

// --- TYPE DEFINITIONS ---
interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
}

interface CartItem extends MenuItem {
  quantity: number;
}

// --- MAIN APP COMPONENT ---
export default function FirestoreFeastPage() {
  // --- STATE MANAGEMENT ---
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [firebaseApp, setFirebaseApp] = useState<FirebaseApp | null>(null);
  const [db, setDb] = useState<Firestore | null>(null);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [validationStatus, setValidationStatus] = useState<'idle' | 'validating' | 'valid' | 'invalid'>('idle');
  const [validatedOrderId, setValidatedOrderId] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  
  const { toast } = useToast();

  // --- FIREBASE INITIALIZATION & AUTHENTICATION ---
  useEffect(() => {
    // These global variables would be injected by the environment.
    // For demonstration, they are defined here.
    // REPLACE WITH YOUR ACTUAL FIREBASE CONFIG.
    const __firebase_config = {
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    };
    // This is a placeholder for a custom token you would generate for a user.
    const __initial_auth_token = process.env.NEXT_PUBLIC_FIREBASE_INITIAL_AUTH_TOKEN;

    if (!__firebase_config.apiKey) {
      console.error("Firebase config is missing. Please set up your .env.local file.");
      toast({
        title: "Configuration Error",
        description: "Firebase is not configured. The app will not work.",
        variant: "destructive",
      });
      setLoading(false);
      return;
    }

    try {
      const app = initializeApp(__firebase_config);
      setFirebaseApp(app);
      setDb(getFirestore(app));
      const auth = getAuth(app);

      onAuthStateChanged(auth, (user) => {
        if (user) {
          setUser(user);
        } else if (__initial_auth_token) {
          signInWithCustomToken(auth, __initial_auth_token).catch((error) => {
            console.error("Authentication Error:", error);
            toast({ title: "Authentication Failed", description: error.message, variant: "destructive" });
          });
        }
      });
    } catch (error) {
      console.error("Firebase Initialization Error:", error);
      toast({ title: "Initialization Failed", description: "Could not initialize Firebase.", variant: "destructive" });
      setLoading(false);
    }
  }, [toast]);

  // --- REAL-TIME MENU FETCHING ---
  useEffect(() => {
    if (!db || !user) return;

    const menuCollection = collection(db, "menu");
    const unsubscribe = onSnapshot(menuCollection, (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as MenuItem));
      setMenuItems(items);
      setLoading(false);
    }, (error) => {
      console.error("Firestore Read Error:", error);
      toast({ title: "Error Fetching Menu", description: "Could not load menu items.", variant: "destructive" });
      setLoading(false);
    });

    return () => unsubscribe();
  }, [db, user, toast]);

  // --- DERIVED STATE & CALCULATIONS ---
  const groupedMenu = useMemo(() => {
    return menuItems.reduce((acc, item) => {
      const { category } = item;
      if (!acc[category]) acc[category] = [];
      acc[category].push(item);
      return acc;
    }, {} as Record<string, MenuItem[]>);
  }, [menuItems]);

  const { subtotal, tax, grandTotal } = useMemo(() => {
    const sub = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
    const taxAmount = sub * 0.10;
    const total = sub + taxAmount;
    return { subtotal: sub, tax: taxAmount, grandTotal: total };
  }, [cart]);


  // --- CART & ORDER HANDLERS ---
  const addToCart = useCallback((item: MenuItem) => {
    setCart(prevCart => {
      const existingItem = prevCart.find(cartItem => cartItem.id === item.id);
      if (existingItem) {
        return prevCart.map(cartItem =>
          cartItem.id === item.id ? { ...cartItem, quantity: cartItem.quantity + 1 } : cartItem
        );
      }
      return [...prevCart, { ...item, quantity: 1 }];
    });
    toast({ title: `${item.name} added to cart!`, duration: 2000 });
  }, [toast]);

  const updateQuantity = useCallback((itemId: string, delta: number) => {
    setCart(prevCart => {
      const targetItem = prevCart.find(item => item.id === itemId);
      if (!targetItem) return prevCart;

      const newQuantity = targetItem.quantity + delta;
      if (newQuantity <= 0) {
        return prevCart.filter(item => item.id !== itemId);
      }
      return prevCart.map(item =>
        item.id === itemId ? { ...item, quantity: newQuantity } : item
      );
    });
  }, []);
  
  const handleCheckout = async () => {
    if (!db || !user || cart.length === 0) return;

    setIsSubmitting(true);
    const orderObject = {
      userId: user.uid,
      timestamp: serverTimestamp(),
      items: cart.map(item => ({ name: item.name, quantity: item.quantity, price: item.price })),
      grandTotal: grandTotal,
    };

    try {
      const ordersCollection = collection(db, "orders");
      const newOrderRef = await addDoc(ordersCollection, orderObject);

      setCart([]);
      setValidationStatus('validating');
      setIsModalOpen(true);
      
      try {
        const validationResult = await validateOrderId({ orderId: newOrderRef.id });
        setValidatedOrderId(newOrderRef.id);
        if (validationResult.isValid) {
          setValidationStatus('valid');
        } else {
          setValidationStatus('invalid');
          setValidationError(validationResult.reason || 'Unknown validation error.');
        }
      } catch (aiError) {
        console.error("AI validation failed:", aiError);
        setValidationStatus('valid'); // Fallback to valid
        setValidatedOrderId(newOrderRef.id);
        toast({ title: "Could not validate Order ID", description: "Displaying unverified ID.", variant: "destructive" });
      }

    } catch (error) {
      console.error("Firestore Write Error:", error);
      toast({ title: "Order Failed", description: "Could not place your order.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    // Reset validation state after a short delay to allow for fade-out animation
    setTimeout(() => {
        setValidationStatus('idle');
        setValidatedOrderId(null);
        setValidationError(null);
    }, 300);
  };


  // --- RENDER LOGIC ---
  const renderMenuSkeletons = () => (
    Array.from({ length: 3 }).map((_, i) => (
      <div key={i} className="mb-12">
        <Skeleton className="h-8 w-1/4 mb-6" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, j) => (
            <Card key={j} className="overflow-hidden">
              <CardHeader>
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-full mt-2" />
                <Skeleton className="h-4 w-2/3 mt-1" />
              </CardHeader>
              <CardFooter className="flex justify-between items-center">
                <Skeleton className="h-6 w-1/4" />
                <Skeleton className="h-10 w-10 rounded-full" />
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    ))
  );

  return (
    <div className="flex bg-background min-h-screen font-body">
      {/* Menu Section */}
      <main className="flex-1 p-6 md:p-8 lg:p-12">
        <div className="flex items-center gap-4 mb-8">
            <Utensils className="w-10 h-10 text-primary"/>
            <h1 className="text-4xl md:text-5xl font-headline font-bold text-foreground">
            Firestore Feast
            </h1>
        </div>
        
        {loading ? renderMenuSkeletons() : (
          Object.keys(groupedMenu).length > 0 ? Object.entries(groupedMenu).map(([category, items]) => (
            <div key={category} className="mb-12">
              <h2 className="text-3xl font-headline font-bold text-primary mb-6">{category}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {items.map(item => (
                  <Card key={item.id} className="flex flex-col bg-card border-border hover:border-primary transition-all duration-300 transform hover:-translate-y-1">
                    <CardHeader>
                      <CardTitle className="text-xl text-foreground">{item.name}</CardTitle>
                      <CardDescription className="text-muted-foreground h-12">{item.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-grow"></CardContent>
                    <CardFooter className="flex justify-between items-center mt-auto">
                      <p className="text-lg font-semibold text-accent">${item.price.toFixed(2)}</p>
                      <Button size="icon" variant="ghost" className="text-accent hover:bg-accent/20 rounded-full" onClick={() => addToCart(item)}>
                        <PlusCircle className="h-7 w-7" />
                        <span className="sr-only">Add to cart</span>
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            </div>
          )) : (
            <div className="text-center py-20">
              <h2 className="text-2xl font-semibold text-muted-foreground">The kitchen is currently closed.</h2>
              <p className="text-muted-foreground mt-2">Please check back later for our delicious menu!</p>
            </div>
          )
        )}
      </main>

      {/* Cart Sidebar Section */}
      <aside className="w-full max-w-sm border-l border-border bg-card flex flex-col h-screen sticky top-0">
        <header className="p-6 border-b border-border">
          <h2 className="text-2xl font-headline font-bold text-foreground">Your Order</h2>
        </header>

        <ScrollArea className="flex-grow">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground p-4">
              <ShoppingCart className="h-16 w-16 mb-4" />
              <p className="font-semibold">Your cart is empty</p>
              <p className="text-sm">Add items from the menu to get started.</p>
            </div>
          ) : (
            <ul className="divide-y divide-border p-4">
              {cart.map(item => (
                <li key={item.id} className="py-4 flex items-center gap-4">
                  <div className="flex-grow">
                    <p className="font-semibold text-foreground">{item.name}</p>
                    <p className="text-sm text-muted-foreground">${item.price.toFixed(2)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="icon" variant="outline" className="h-8 w-8 rounded-full" onClick={() => updateQuantity(item.id, -1)}>
                      <Minus className="h-4 w-4" />
                    </Button>
                    <span className="w-8 text-center font-mono font-semibold">{item.quantity}</span>
                    <Button size="icon" variant="outline" className="h-8 w-8 rounded-full" onClick={() => updateQuantity(item.id, 1)}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
        
        {cart.length > 0 && (
          <footer className="p-6 border-t border-border mt-auto">
            <div className="space-y-2 text-sm text-muted-foreground">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-medium text-foreground">${subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Tax (10%)</span>
                <span className="font-medium text-foreground">${tax.toFixed(2)}</span>
              </div>
            </div>
            <Separator className="my-4 bg-border" />
            <div className="flex justify-between text-lg font-bold text-foreground mb-4">
              <span>Grand Total</span>
              <span>${grandTotal.toFixed(2)}</span>
            </div>
            <Button
              className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-lg h-12"
              onClick={handleCheckout}
              disabled={isSubmitting || cart.length === 0}
            >
              {isSubmitting ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                'Place Order'
              )}
            </Button>
          </footer>
        )}
      </aside>

      {/* Confirmation Dialog */}
      <Dialog open={isModalOpen} onOpenChange={closeModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-2xl text-center">
              {validationStatus === 'invalid' ? 'Order Issue' : 'Order Placed!'}
            </DialogTitle>
          </DialogHeader>
          <DialogDescription className="text-center min-h-[6rem] flex items-center justify-center">
            {validationStatus === 'validating' && <LoaderCircle className="h-8 w-8 animate-spin text-primary" />}
            {validationStatus === 'valid' && (
              <div className="space-y-2">
                  <p>Your order has been placed successfully!</p>
                  <p className="font-semibold">Your Order ID is:</p>
                  <p className="font-mono text-accent bg-white/10 px-2 py-1 rounded-md text-sm">{validatedOrderId}</p>
              </div>
            )}
            {validationStatus === 'invalid' && (
              <div className="space-y-2 text-destructive-foreground/90">
                  <p>There was an issue validating your order ID.</p>
                  <p className="font-semibold">Reason:</p>
                  <p className="font-mono text-sm bg-destructive/80 px-2 py-1 rounded-md">{validationError}</p>
              </div>
            )}
          </DialogDescription>
          <DialogFooter>
            <Button onClick={closeModal} className="w-full">Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
