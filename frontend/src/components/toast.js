import { createContext, useContext } from "react";
export const Toasts = createContext(null);
export const useToast = () => useContext(Toasts);
