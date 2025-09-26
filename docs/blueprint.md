# **App Name**: Firestore Feast

## Core Features:

- Menu Display: Fetch and display menu items from the 'menu' collection in Firestore, grouped by category.
- Add to Cart: Allow users to add items to a local cart state with quantity adjustment.
- Cart Summary: Display a persistent cart summary with item list, quantities, subtotal, tax, and grand total.
- Order Submission: Construct an order object with user ID, timestamp, items, and total, then save it to the 'orders' collection in Firestore.
- Checkout Validation: Disable the 'Place Order' button if the cart is empty.
- Order Confirmation: Display a styled confirmation modal with the Firestore document ID after a successful order.
- ID validator tool: AI-powered validator tool that screens any order id shown to the user and ensures it is valid before displaying the order complete message.

## Style Guidelines:

- Primary color: Crimson red (#DC143C), reminiscent of hearty tomato sauce, and appropriate to high contrast, but distinguishable from the red requested.
- Background color: Very dark grey (#121212), suitable to a dark color scheme.
- Accent color: Coral red (#FF8069) for highlights and interactive elements, distinctly different from primary and background.
- Body and headline font: 'Inter', a sans-serif suitable for body and headlines
- Code font: 'Source Code Pro' for displaying code snippets.
- Minimalist, line-based icons for menu categories and cart actions.
- Persistent sidebar for cart summary, ensuring visibility across the application.