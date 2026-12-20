import { BrowserRouter, Route, Routes } from "react-router";
import { CartProvider } from "./lib/cart";
import { MouseProvider } from "./lib/mouse";
import { PaletteProvider } from "./lib/palette";
import { SidebarProvider } from "./lib/sidebar";
import { ThemeProvider } from "./lib/theme";
import { Layout } from "./components/Layout";
import { Home } from "./pages/Home";
import { Catalog } from "./pages/Catalog";
import { ProductPage } from "./pages/ProductPage";
import { Cart } from "./pages/Cart";
import { About } from "./pages/About";

export default function App() {
  return (
    <ThemeProvider>
    <PaletteProvider>
    <MouseProvider>
    <SidebarProvider>
    <CartProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="catalog" element={<Catalog />} />
            <Route path="product/:id" element={<ProductPage />} />
            <Route path="cart" element={<Cart />} />
            <Route path="about" element={<About />} />
            <Route path="*" element={<p className="text-muted-foreground">Страница не найдена.</p>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </CartProvider>
    </SidebarProvider>
    </MouseProvider>
    </PaletteProvider>
    </ThemeProvider>
  );
}
