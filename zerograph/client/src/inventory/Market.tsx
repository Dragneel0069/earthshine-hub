import { MarketplaceListings } from '../components/marketplace/MarketplaceListings'
import { MyOrders } from '../components/marketplace/MyOrders'
import { useAuth } from '../hooks/useAuth'
import { accountsEnabled } from '../integrations/supabase/client'
export default function Market(){
 const {user}=useAuth()
 return <main className="container py-12">
 <a href="/" className="text-primary font-semibold">← ZeroGraph</a>
 <h1 className="text-4xl font-semibold my-8">Carbon credit marketplace</h1>
 <p className="mb-8">Review each project’s registry and vintage before ordering. Report retired credits separately from gross emissions.</p>
 {accountsEnabled?<><MarketplaceListings/>{user&&<MyOrders/>}</>:<p>Project listings and orders are unavailable in this offline workspace.</p>}
 </main>
}
