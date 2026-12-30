import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

const productSchema = new mongoose.Schema({
  name:String, category:String, brand:String, price:Number, rating:Number,
  description:String, image:String, source:String, tags:[String], sizes:[String]
}, { timestamps:true });
const recordSchema = new mongoose.Schema({ payload:mongoose.Schema.Types.Mixed }, { timestamps:true });
const Product = mongoose.models.Product || mongoose.model("Product", productSchema);
const Cart = mongoose.models.Cart || mongoose.model("Cart", recordSchema);
const Wishlist = mongoose.models.Wishlist || mongoose.model("Wishlist", recordSchema);
const RFQ = mongoose.models.RFQ || mongoose.model("RFQ", recordSchema);
const Order = mongoose.models.Order || mongoose.model("Order", recordSchema);
const Ledger = mongoose.models.Ledger || mongoose.model("Ledger", recordSchema);

export const seedProducts = [
 {id:"p1",name:"Ivory Embroidered Kurta Set",category:"clothing",brand:"Aarohi Studio",price:1640,rating:4.5,description:"Cotton blend, subtle embroidery",image:"https://images.unsplash.com/photo-1583391733956-6c78276477e3?w=700",source:"Looksy Demo Catalogue",tags:["wedding","ethnic","ivory"],sizes:["S","M","L"]},
 {id:"p2",name:"Gold-tone Statement Earrings",category:"jewellery",brand:"Mira",price:120,rating:4.3,description:"Lightweight festive earrings",image:"https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?w=700",source:"Looksy Demo Catalogue",tags:["wedding","gold","accessory"]},
 {id:"p3",name:"Classic Glass Bangles Set",category:"accessories",brand:"Rang",price:90,rating:4.1,description:"Set of six bangles",image:"https://images.unsplash.com/photo-1617038220319-276d3cfab638?w=700",source:"Looksy Demo Catalogue",tags:["wedding","traditional"]},
 {id:"p4",name:"Embellished Jutti",category:"footwear",brand:"Raahi",price:550,rating:4.4,description:"Festive embroidered flats",image:"https://images.unsplash.com/photo-1562273138-f46be4ebdf33?w=700",source:"Looksy Demo Catalogue",tags:["wedding","ethnic","footwear"]},
 {id:"p5",name:"Minimal Pearl Necklace",category:"jewellery",brand:"Mira",price:260,rating:4.6,description:"Pearl-look everyday necklace",image:"https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?w=700",source:"Looksy Demo Catalogue",tags:["minimal","pearl","accessory"]},
 {id:"p6",name:"Blue Printed Casual Dress",category:"clothing",brand:"Nila",price:1290,rating:4.2,description:"Breathable printed day dress",image:"https://images.unsplash.com/photo-1496747611176-843222e1e57c?w=700",source:"Looksy Demo Catalogue",tags:["casual","blue","dress"]},
 {id:"p7",name:"Tan Everyday Sling Bag",category:"accessories",brand:"CarryCo",price:799,rating:4.2,description:"Compact crossbody bag",image:"https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=700",source:"Looksy Demo Catalogue",tags:["casual","bag"]},
 {id:"p8",name:"Black Office Trousers",category:"clothing",brand:"Form",price:999,rating:4.4,description:"Straight-fit formal trousers",image:"https://images.unsplash.com/photo-1506629905607-d9b297d7d9d0?w=700",source:"Looksy Demo Catalogue",tags:["office","formal","black"]}
];

let memory = { products:[...seedProducts], cart:[], wishlist:[], rfqs:[], orders:[], ledger:[] };
export async function initStore() {
  if (process.env.MONGO_URI) {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB connected");
  } else console.log("Running with in-memory persistence (set MONGO_URI for persistence)");
}
export async function getProducts() {
  if (mongoose.connection.readyState === 1) {
    const docs = await Product.find().lean();
    return docs.map(d=>({...d,id:String(d._id)}));
  }
  return memory.products;
}
export async function addRecord(kind, payload) {
  const id = randomUUID(), item = {id,...payload,createdAt:new Date().toISOString()};
  if (mongoose.connection.readyState === 1) {
    const Model = {cart:Cart,wishlist:Wishlist,rfq:RFQ,order:Order,ledger:Ledger}[kind];
    const doc = await Model.create({payload:item});
    return {...item,id:String(doc._id)};
  }
  memory[kind === "rfq" ? "rfqs" : kind === "order" ? "orders" : kind === "ledger" ? "ledger" : kind].push(item);
  return item;
}
export async function listRecords(kind) {
  if (mongoose.connection.readyState === 1) {
    const Model = {cart:Cart,wishlist:Wishlist,rfq:RFQ,order:Order,ledger:Ledger}[kind];
    const docs = await Model.find().sort({createdAt:-1}).lean();
    return docs.map(d=>({ ...d.payload, id: String(d._id) }));
  }
  return memory[kind === "rfq" ? "rfqs" : kind === "order" ? "orders" : kind === "ledger" ? "ledger" : kind];
}
export async function removeMemoryRecord(kind,id) {
  const key = kind === "wishlist" ? "wishlist" : "cart";
  memory[key] = memory[key].filter(x=>x.id!==id);
}

export async function updateRecord(kind, id, updates) {
  if (mongoose.connection.readyState === 1) {
    const Model = {cart:Cart,wishlist:Wishlist,rfq:RFQ,order:Order,ledger:Ledger}[kind];
    if (!Model) throw new Error("Unsupported record type");
    const existing = await Model.findById(id).lean();
    if (!existing) return null;
    const next = { ...existing.payload, ...updates, id: String(existing._id) };
    await Model.findByIdAndUpdate(id, { $set: { payload: next } });
    return next;
  }
  const key = kind === "rfq" ? "rfqs" : kind === "order" ? "orders" : kind === "ledger" ? "ledger" : kind;
  const item = memory[key]?.find(entry => entry.id === id);
  if (!item) return null;
  Object.assign(item, updates);
  return item;
}
