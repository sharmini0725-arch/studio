import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously as firebaseSignInAnonymously, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

let app: FirebaseApp;
let auth: Auth;
let db: Firestore;

// This function ensures that we initialize Firebase only once.
function initializeFirebase() {
    if (getApps().length > 0) {
        app = getApp();
    } else {
        // Check if all required config values are present
        if (firebaseConfig.apiKey && firebaseConfig.projectId) {
            app = initializeApp(firebaseConfig);
        } else {
            console.error('Firebase config is missing. Make sure to set NEXT_PUBLIC_FIREBASE variables in your environment.');
            // Return nulls or throw an error to prevent the app from trying to use uninitialized services
            return { app: null, auth: null, db: null };
        }
    }
    
    auth = getAuth(app);
    db = getFirestore(app);

    return { app, auth, db };
}

// Initialize and export.
// The check for window ensures this only runs on the client-side.
if (typeof window !== 'undefined') {
    const services = initializeFirebase();
    if (services.app) {
        app = services.app;
        auth = services.auth!;
        db = services.db!;
    }
}


const signInAnonymously = (authInstance: Auth) => {
    return firebaseSignInAnonymously(authInstance);
};

export { app, auth, db, signInAnonymously };