const express=require('express')
const cors=require('cors')
const helmet=require('helmet')
const rateLimit=require('express-rate-limit')
const mysql=require('mysql2/promise')
const jwt=require('jsonwebtoken')
const bcrypt=require('bcryptjs')
const path=require('path')

const app=express()
app.set('trust proxy',1)

function envValue(name,fallback=''){
 const raw=String(process.env[name]??fallback).trim()
 const withoutPrefix=raw.replace(new RegExp(`^${name}\\s*=\\s*`,'i'),'').trim()
 return withoutPrefix.replace(/^['"]|['"]$/g,'')
}
function cleanOrigin(value){
 try{return new URL(String(value||'').trim()).origin}catch{return String(value||'').trim().replace(/\/$/,'')}
}

const PORT=Number(envValue('PORT','5000'))||5000
const JWT_SECRET=envValue('JWT_SECRET','change-this-in-production')
const SITE_URL=cleanOrigin(envValue('SITE_URL','https://edufileconsultancy.online'))
const configuredOrigins=envValue('CLIENT_URL','https://edufileconsultancy.online,https://www.edufileconsultancy.online')
 .split(',').map(cleanOrigin).filter(Boolean)
const allowed=[...new Set([
 SITE_URL,
 'https://edufileconsultancy.online',
 'https://www.edufileconsultancy.online',
 ...configuredOrigins,
 ...(process.env.NODE_ENV==='production'?[]:['http://localhost:5173','http://localhost:5000'])
])]
app.use(helmet({
 contentSecurityPolicy:{
  directives:{
   defaultSrc:["'self'"],
   scriptSrc:["'self'"],
   styleSrc:["'self'","'unsafe-inline'","https:"],
   imgSrc:["'self'","data:","https:"],
   fontSrc:["'self'","data:","https:"],
   connectSrc:["'self'",...allowed,'https://*.googleapis.com','https://*.firebaseio.com','https://*.firebaseapp.com','https://script.google.com','https://script.googleusercontent.com','https://generativelanguage.googleapis.com'],
   frameSrc:["'self'",'https://docs.google.com','https://*.firebaseapp.com'],
   objectSrc:["'none'"],
   baseUri:["'self'"],
   frameAncestors:["'self'"]
  }
 },
 crossOriginResourcePolicy:{policy:'cross-origin'}
}))
app.use(cors({origin(origin,cb){
 if(!origin) return cb(null,true)
 const normalized=cleanOrigin(origin)
 if(allowed.includes(normalized)) return cb(null,true)
 return cb(new Error(`Origin not allowed: ${normalized}`))
},credentials:true}))
app.use(express.json({limit:'10mb'}))
app.use('/api/public/leads',rateLimit({windowMs:15*60*1000,max:20,standardHeaders:true,legacyHeaders:false}))
app.use('/api/public/reviews',rateLimit({windowMs:60*60*1000,max:6,standardHeaders:true,legacyHeaders:false,message:{message:'Too many review submissions. Please try again later.'}}))
app.use('/api/auth/login',rateLimit({windowMs:15*60*1000,max:25,standardHeaders:true,legacyHeaders:false}))

const pool=mysql.createPool({
 host:envValue('DB_HOST','localhost'),port:Number(envValue('DB_PORT','3306')),user:envValue('DB_USER','root'),password:envValue('DB_PASSWORD',''),database:envValue('DB_NAME','edufile'),
 waitForConnections:true,connectionLimit:8,ssl:String(envValue('DB_SSL','false')).toLowerCase()==='true'?{rejectUnauthorized:true}:undefined
})
const q=(sql,p=[])=>pool.execute(sql,p).then(([r])=>r)
const slugify=s=>String(s||'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
const safeUser=u=>({id:u.id,name:u.name,email:u.email,role:u.role,active:u.active})

async function initDb(){
 await q(`CREATE TABLE IF NOT EXISTS site_settings (setting_key VARCHAR(100) PRIMARY KEY, setting_value MEDIUMTEXT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`)
 await q(`CREATE TABLE IF NOT EXISTS cms_items (id INT AUTO_INCREMENT PRIMARY KEY,type VARCHAR(40) NOT NULL,title VARCHAR(255) NOT NULL,slug VARCHAR(255) NULL,subtitle VARCHAR(500) NULL,body MEDIUMTEXT NULL,image_url MEDIUMTEXT NULL,icon VARCHAR(50) NULL,data_json JSON NULL,sort_order INT DEFAULT 0,published TINYINT(1) DEFAULT 1,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, INDEX(type), UNIQUE KEY uniq_type_slug(type,slug))`)
 await q(`CREATE TABLE IF NOT EXISTS leads (id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(200) NOT NULL,phone VARCHAR(100) NOT NULL,email VARCHAR(255) NULL,subject VARCHAR(255) NULL,message TEXT NULL,status VARCHAR(40) DEFAULT 'New',source VARCHAR(60) DEFAULT 'website',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`)
 await q(`CREATE TABLE IF NOT EXISTS users (id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(200) NOT NULL,email VARCHAR(255) NOT NULL UNIQUE,password_hash VARCHAR(255) NOT NULL,role VARCHAR(40) DEFAULT 'staff',active TINYINT(1) DEFAULT 1,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`)
 await q(`CREATE TABLE IF NOT EXISTS clients (id INT AUTO_INCREMENT PRIMARY KEY,display_id VARCHAR(40) UNIQUE NULL,client_name VARCHAR(200) NOT NULL,contact_number VARCHAR(100) NULL,email VARCHAR(255) NULL,service VARCHAR(255) NULL,stage VARCHAR(100) DEFAULT 'New Lead',assigned_to VARCHAR(200) NULL,total_fee DECIMAL(12,2) DEFAULT 0,paid_amount DECIMAL(12,2) DEFAULT 0,notes MEDIUMTEXT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`)
 await q(`CREATE TABLE IF NOT EXISTS client_documents (id INT AUTO_INCREMENT PRIMARY KEY,client_id INT NOT NULL,document_name VARCHAR(255) NOT NULL,status VARCHAR(60) DEFAULT 'Pending',document_url MEDIUMTEXT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,CONSTRAINT fk_doc_client FOREIGN KEY(client_id) REFERENCES clients(id) ON DELETE CASCADE)`)
 await q(`CREATE TABLE IF NOT EXISTS client_payments (id INT AUTO_INCREMENT PRIMARY KEY,client_id INT NOT NULL,amount DECIMAL(12,2) NOT NULL,payment_date DATE NULL,method VARCHAR(80) NULL,note TEXT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,CONSTRAINT fk_payment_client FOREIGN KEY(client_id) REFERENCES clients(id) ON DELETE CASCADE)`)
 await q(`CREATE TABLE IF NOT EXISTS client_notes (id INT AUTO_INCREMENT PRIMARY KEY,client_id INT NOT NULL,note MEDIUMTEXT NOT NULL,created_by INT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,CONSTRAINT fk_note_client FOREIGN KEY(client_id) REFERENCES clients(id) ON DELETE CASCADE)`)
 await q(`CREATE TABLE IF NOT EXISTS invoices (id INT AUTO_INCREMENT PRIMARY KEY,invoice_no VARCHAR(50) UNIQUE NOT NULL,client_id INT NOT NULL,description VARCHAR(255) NULL,amount DECIMAL(12,2) DEFAULT 0,status VARCHAR(40) DEFAULT 'Unpaid',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,CONSTRAINT fk_invoice_client FOREIGN KEY(client_id) REFERENCES clients(id) ON DELETE CASCADE)`)
 await q(`CREATE TABLE IF NOT EXISTS audit_log (id BIGINT AUTO_INCREMENT PRIMARY KEY,user_id INT NULL,action VARCHAR(100) NOT NULL,entity_type VARCHAR(80) NULL,entity_id VARCHAR(80) NULL,details TEXT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`)

 const defaults={
  business_name:'Edufile Consultancy',
  tagline:'Study abroad support made clearer',
  phone:'01738-851260',
  email:'edufile.consultancy@gmail.com',
  address:'Mirpur-1, Dhaka-1216, Bangladesh',
  office_hours:'Saturday–Thursday, 10:00 AM–7:00 PM',
  whatsapp:'',
  facebook:'',
  instagram:'',
  linkedin:'',
  youtube:'',
  hero_title:'Your Global Academic Journey Begins Here',
  hero_text:'Exclusive support for students planning to study in Australia & New Zealand, backed by structured application, documentation and visa preparation.',
  about_text:'Established in 2025, Edufile Consultancy was founded to make overseas education planning clearer, more transparent and more organised for students and families in Bangladesh.',
  footer_text:'Education, admissions and student-support services with a clear, organised process.',
  seo_title:'Edufile Consultancy | Study Abroad Support',
  seo_description:'Edufile Consultancy provides education counselling, admission, documentation and student-support services for Australia and New Zealand.',
  logo_url:'',
  favicon_url:'',
  social_image_url:'',
  hero_image_url:'',
  trade_license_image_url:'/assets/tradeliscence.png'
 }
 for(const [k,v] of Object.entries(defaults)) await q('INSERT IGNORE INTO site_settings(setting_key,setting_value) VALUES (?,?)',[k,v])

 const count=(await q('SELECT COUNT(*) c FROM cms_items'))[0].c
 if(!count){
  const seed=[
   ['service','Admission Support','admission-support','University selection and application support','We help you select suitable courses and institutions based on your academic profile, then coordinate the application process from start to finish.',null,'graduation',1,1],
   ['service','Visa Services','visa-services','Structured visa application preparation','Guidance with student visa documentation, Genuine Student preparation, financial evidence organisation and application readiness.',null,'plane',2,1],
   ['service','Scholarship Guidance','scholarship-guidance','Identify suitable scholarship opportunities','We help students identify available university and government scholarship opportunities and prepare supporting applications.',null,'award',3,1],
   ['service','Health Insurance','health-insurance','OSHC and student health cover support','Assistance with arranging suitable overseas student health cover for your study destination.',null,'health',4,1],
   ['service','Student Accommodation','student-accommodation','Pre-departure accommodation assistance','Support finding student accommodation, homestays and other suitable housing close to your study location.',null,'home',5,1],
   ['destination','Australia','australia','World-class education and diverse study pathways','Explore CRICOS-registered institutions, study pathways, post-study options and student life in Australia.','/assets/flgaus.png',null,1,1],
   ['destination','New Zealand','new-zealand','Globally respected education in a welcoming environment','Explore NZQA-approved institutions, post-study pathways and student life in New Zealand.','/assets/flgnzl.png',null,2,1],
   ['package','Package 01','package-01','16,000/-','ICAB Certified Asset Valuation\nNBR Income Tax Return support\nTax acknowledgement documentation',null,null,1,1],
   ['package','Package 02','package-02','19,000/-','ICAB Certified Asset Valuation\nIncome Tax Return support\ne-TIN assistance',null,null,2,1],
   ['package','Package 03','package-03','25,000/-','Certified Asset Valuation\nCorporate business audit support\nIncome Tax Return support',null,null,3,1],
   ['package','Package 04','package-04','28,000/-','Asset Valuation & Tax Return\nFinancial affidavit drafting\nSource of fund explanation support',null,null,4,1],
   ['package','Package 06','package-06','39,000/-','Asset Valuation & Tax Return\nGS/SOP support\nSponsor employment documentation support',null,null,5,1],
   ['package','Package 09','package-09','52,000/-','Complete portfolio assessment\nBusiness audit and tax documentation support\nPremium documentation coordination',null,null,6,1],
   ['resource','Understanding Australia’s Genuine Student Requirement','genuine-student-requirement','Student visa preparation','A practical overview of how Genuine Student questions fit into a student visa application and the importance of consistent supporting evidence.',null,null,1,1],
   ['resource','How to Organise Financial Evidence','financial-evidence-guide','Documentation guide','Tips for presenting sponsorship, income, property, bank and source-of-fund records in a clear and consistent manner.',null,null,2,1],
   ['resource','Scholarship Planning for 2026','scholarship-planning-2026','Scholarship guide','How to shortlist scholarships and prepare academic and supporting documents before application deadlines.',null,null,3,1],
   ['university','Partner Institutions','partner-institutions','Add your partner institutions from Admin','Use this section to publish universities, colleges and institutions represented by Edufile Consultancy.',null,null,1,0],
   ['team','Edufile Team','edufile-team','Add counsellors and staff from Admin','Create individual team profiles with role, bio and photo using the dynamic content manager.',null,null,1,0],
   ['faq','How do I start?','how-do-i-start','Book a consultation','Contact Edufile with your academic profile, English result (if available), preferred destination and study goals.',null,null,1,1],
   ['gallery','Edufile Gallery','edufile-gallery','Add office, event and student images from Admin','Upload or link images and publish them to the gallery.',null,null,1,0]
  ]
  for(const r of seed) await q('INSERT INTO cms_items(type,title,slug,subtitle,body,image_url,icon,sort_order,published) VALUES (?,?,?,?,?,?,?,?,?)',r)
 }
 const email=envValue('ADMIN_EMAIL','admin@edufileconsultancy.online')
 const exists=(await q('SELECT id FROM users WHERE email=?',[email]))[0]
 if(!exists){const ph=await bcrypt.hash(envValue('ADMIN_PASSWORD','ChangeMe123!'),12);await q('INSERT INTO users(name,email,password_hash,role,active) VALUES (?,?,?,?,1)',[envValue('ADMIN_NAME','Edufile Administrator'),email,ph,'super_admin']);console.log('Initial admin created:',email)}
}

function auth(req,res,next){const h=req.headers.authorization||'';const token=h.startsWith('Bearer ')?h.slice(7):'';try{req.user=jwt.verify(token,JWT_SECRET);next()}catch{return res.status(401).json({message:'Please sign in again.'})}}
const admin=(req,res,next)=>['super_admin','admin'].includes(req.user?.role)?next():res.status(403).json({message:'Admin access required.'})
async function audit(req,action,type,id,details=''){try{await q('INSERT INTO audit_log(user_id,action,entity_type,entity_id,details) VALUES (?,?,?,?,?)',[req.user?.id||null,action,type,String(id||''),String(details||'').slice(0,2000)])}catch{}}

app.get('/health',(req,res)=>res.json({ok:true,service:'Edufile API v2'}))
app.get('/robots.txt',(req,res)=>{
 res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /crm\nSitemap: ${SITE_URL}/sitemap.xml\n`)
})
app.get('/sitemap.xml',async(req,res,next)=>{try{
 const staticPaths=['/','/services','/destinations','/packages','/resources','/universities','/team','/gallery','/faq','/testimonials','/reviews','/about','/contact']
 const dynamic=await q("SELECT type,slug,updated_at FROM cms_items WHERE published=1 AND type IN ('service','destination') AND slug IS NOT NULL")
 const urls=[
  ...staticPaths.map(pathname=>({loc:`${SITE_URL}${pathname}`,lastmod:new Date().toISOString()})),
  ...dynamic.map(x=>({loc:`${SITE_URL}/${x.type==='service'?'services':'destinations'}/${x.slug}`,lastmod:new Date(x.updated_at).toISOString()}))
 ]
 const xml=`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(x=>`  <url><loc>${x.loc}</loc><lastmod>${x.lastmod}</lastmod></url>`).join('\n')}\n</urlset>`
 res.type('application/xml').send(xml)
}catch(e){next(e)}})
app.get('/api/public/bootstrap',async(req,res,next)=>{try{const s=await q('SELECT setting_key,setting_value FROM site_settings');const settings=Object.fromEntries(s.map(x=>[x.setting_key,x.setting_value]));const items=await q('SELECT * FROM cms_items WHERE published=1 ORDER BY type,sort_order,id');const by=t=>items.filter(x=>x.type===t);res.json({settings,services:by('service'),destinations:by('destination'),packages:by('package'),resources:by('resource'),team:by('team'),testimonials:by('testimonial'),faqs:by('faq'),universities:by('university'),gallery:by('gallery')})}catch(e){next(e)}})
app.post('/api/public/leads',async(req,res,next)=>{try{const {name,phone,email='',subject='General Consultation',message=''}=req.body||{};if(!name||!phone)return res.status(400).json({message:'Name and phone are required.'});const r=await q('INSERT INTO leads(name,phone,email,subject,message) VALUES (?,?,?,?,?)',[String(name).slice(0,200),String(phone).slice(0,100),String(email).slice(0,255),String(subject).slice(0,255),String(message).slice(0,5000)]);res.status(201).json({ok:true,id:r.insertId})}catch(e){next(e)}})

// Public review form — always pending moderation. Uses existing CMS testimonial type and JSON country metadata.
app.post('/api/public/reviews',async(req,res,next)=>{try{
 const x=req.body||{}
 if(x.website)return res.status(201).json({ok:true}) // honeypot (no database write)
 const name=String(x.name||'').trim(),service=String(x.service||'').trim(),country=String(x.country||'').trim(),comment=String(x.comment||'').trim(),rating=Number(x.rating)
 if(x.consent!==true)return res.status(400).json({message:'Please consent to public display before submitting.'})
 if(!Number.isInteger(rating)||rating<1||rating>5)return res.status(400).json({message:'Please select a star rating from 1 to 5.'})
 if(name.length<2||name.length>120||service.length<2||service.length>180||country.length<2||country.length>100||comment.length<10||comment.length>2000)return res.status(400).json({message:'Please provide your name, service, country and comments (at least 10 characters).'} )
 await q('INSERT INTO cms_items(type,title,slug,subtitle,body,data_json,sort_order,published) VALUES (?,?,?,?,?,?,?,?)',['testimonial',name,null,service,comment,JSON.stringify({country,rating,source:'client-submission'}),0,0])
 res.status(201).json({ok:true,message:'Your review has been submitted for approval.'})
}catch(e){next(e)}})

app.post('/api/auth/login',async(req,res,next)=>{try{const {email,password}=req.body||{};const rows=await q('SELECT * FROM users WHERE email=? AND active=1',[email]);const u=rows[0];if(!u||!(await bcrypt.compare(password||'',u.password_hash)))return res.status(401).json({message:'Incorrect email or password.'});const token=jwt.sign({id:u.id,email:u.email,role:u.role,name:u.name},JWT_SECRET,{expiresIn:'12h'});res.json({token,user:safeUser(u)})}catch(e){next(e)}})
app.get('/api/auth/me',auth,async(req,res)=>{const rows=await q('SELECT * FROM users WHERE id=?',[req.user.id]);res.json(safeUser(rows[0]))})

app.get('/api/crm/dashboard',auth,async(req,res,next)=>{try{const clients=(await q('SELECT COUNT(*) c FROM clients'))[0].c;const activeClients=(await q("SELECT COUNT(*) c FROM clients WHERE stage NOT IN ('Closed','Enrolled','Visa Refused')"))[0].c;const leads=(await q("SELECT COUNT(*) c FROM leads WHERE status='New'"))[0].c;const outstanding=(await q('SELECT COALESCE(SUM(GREATEST(total_fee-paid_amount,0)),0) s FROM clients'))[0].s;const recent=await q('SELECT *,GREATEST(total_fee-paid_amount,0) balance FROM clients ORDER BY updated_at DESC LIMIT 8');res.json({clients,activeClients,leads,outstanding,recent})}catch(e){next(e)}})
app.get('/api/crm/clients',auth,async(req,res,next)=>{try{res.json(await q('SELECT *,GREATEST(total_fee-paid_amount,0) balance FROM clients ORDER BY updated_at DESC'))}catch(e){next(e)}})
app.post('/api/crm/clients',auth,async(req,res,next)=>{try{const x=req.body||{};const r=await q('INSERT INTO clients(client_name,contact_number,email,service,stage,assigned_to,total_fee,paid_amount,notes) VALUES (?,?,?,?,?,?,?,?,?)',[x.client_name,x.contact_number||'',x.email||'',x.service||'',x.stage||'New Lead',x.assigned_to||'',Number(x.total_fee||0),Number(x.paid_amount||0),x.notes||'']);const display=`EFC${String(r.insertId).padStart(5,'0')}`;await q('UPDATE clients SET display_id=? WHERE id=?',[display,r.insertId]);await audit(req,'CREATE','client',r.insertId,x.client_name);res.status(201).json({id:r.insertId,display_id:display})}catch(e){next(e)}})
app.put('/api/crm/clients/:id',auth,async(req,res,next)=>{try{const x=req.body||{};await q('UPDATE clients SET client_name=?,contact_number=?,email=?,service=?,stage=?,assigned_to=?,total_fee=?,paid_amount=?,notes=? WHERE id=?',[x.client_name,x.contact_number||'',x.email||'',x.service||'',x.stage||'New Lead',x.assigned_to||'',Number(x.total_fee||0),Number(x.paid_amount||0),x.notes||'',req.params.id]);await audit(req,'UPDATE','client',req.params.id,x.client_name);res.json({ok:true})}catch(e){next(e)}})
app.delete('/api/crm/clients/:id',auth,admin,async(req,res,next)=>{try{await q('DELETE FROM clients WHERE id=?',[req.params.id]);await audit(req,'DELETE','client',req.params.id);res.json({ok:true})}catch(e){next(e)}})
app.get('/api/crm/documents',auth,async(req,res,next)=>{try{res.json(await q('SELECT d.*,c.client_name,c.display_id FROM client_documents d JOIN clients c ON c.id=d.client_id ORDER BY d.updated_at DESC'))}catch(e){next(e)}})
app.post('/api/crm/documents',auth,async(req,res,next)=>{try{const x=req.body||{};const r=await q('INSERT INTO client_documents(client_id,document_name,status,document_url) VALUES (?,?,?,?)',[x.client_id,x.document_name,x.status||'Pending',x.document_url||'']);await audit(req,'CREATE','document',r.insertId,x.document_name);res.status(201).json({id:r.insertId})}catch(e){next(e)}})
app.delete('/api/crm/documents/:id',auth,async(req,res,next)=>{try{await q('DELETE FROM client_documents WHERE id=?',[req.params.id]);await audit(req,'DELETE','document',req.params.id);res.json({ok:true})}catch(e){next(e)}})
app.get('/api/crm/invoices',auth,async(req,res,next)=>{try{res.json(await q('SELECT i.*,c.client_name,c.display_id FROM invoices i JOIN clients c ON c.id=i.client_id ORDER BY i.created_at DESC'))}catch(e){next(e)}})
app.post('/api/crm/invoices',auth,async(req,res,next)=>{try{const x=req.body||{};const n=`INV-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;const r=await q('INSERT INTO invoices(invoice_no,client_id,description,amount,status) VALUES (?,?,?,?,?)',[n,x.client_id,x.description||'',Number(x.amount||0),x.status||'Unpaid']);await audit(req,'CREATE','invoice',r.insertId,n);res.status(201).json({id:r.insertId,invoice_no:n})}catch(e){next(e)}})

app.get('/api/admin/dashboard',auth,async(req,res,next)=>{try{
 const totalLeads=(await q('SELECT COUNT(*) c FROM leads'))[0].c
 const newLeads=(await q("SELECT COUNT(*) c FROM leads WHERE status='New'"))[0].c
 const published=(await q('SELECT COUNT(*) c FROM cms_items WHERE published=1'))[0].c
 const staff=(await q('SELECT COUNT(*) c FROM users WHERE active=1'))[0].c
 const recent=await q('SELECT id,name,phone,subject,status,created_at FROM leads ORDER BY created_at DESC LIMIT 8')
 res.json({totalLeads,newLeads,published,staff,recent})
}catch(e){next(e)}})
app.get('/api/admin/leads',auth,async(req,res,next)=>{try{res.json(await q('SELECT * FROM leads ORDER BY created_at DESC'))}catch(e){next(e)}})
app.put('/api/admin/leads/:id',auth,async(req,res,next)=>{try{await q('UPDATE leads SET status=? WHERE id=?',[req.body.status||'New',req.params.id]);await audit(req,'UPDATE','lead',req.params.id,req.body.status);res.json({ok:true})}catch(e){next(e)}})
app.delete('/api/admin/leads/:id',auth,admin,async(req,res,next)=>{try{await q('DELETE FROM leads WHERE id=?',[req.params.id]);await audit(req,'DELETE','lead',req.params.id);res.json({ok:true})}catch(e){next(e)}})
app.get('/api/admin/cms',auth,async(req,res,next)=>{try{res.json(await q('SELECT * FROM cms_items WHERE type=? ORDER BY sort_order,id',[req.query.type||'service']))}catch(e){next(e)}})
function cmsJson(x){const v=x.data_json;if(v===undefined||v===null||v==='')return null;return typeof v==='string'?v:JSON.stringify(v)}
function cmsSlug(x){return x.type==='testimonial'?(x.slug?slugify(x.slug):null):(x.slug?slugify(x.slug):slugify(x.title))}
app.post('/api/admin/cms',auth,admin,async(req,res,next)=>{try{const x=req.body||{};if(x.type==='testimonial'&&(!String(x.title||'').trim()||!String(x.subtitle||'').trim()||!String(x.body||'').trim()))return res.status(400).json({message:'A review requires a client name, service and comments.'});const slug=cmsSlug(x);const r=await q('INSERT INTO cms_items(type,title,slug,subtitle,body,image_url,icon,data_json,sort_order,published) VALUES (?,?,?,?,?,?,?,?,?,?)',[x.type,x.title,slug,x.subtitle||'',x.body||'',x.image_url||'',x.icon||'',cmsJson(x),Number(x.sort_order||0),Number(x.published??1)]);await audit(req,'CREATE','cms',r.insertId,`${x.type}:${x.title}`);res.status(201).json({id:r.insertId})}catch(e){next(e)}})
app.put('/api/admin/cms/:id',auth,admin,async(req,res,next)=>{try{const x=req.body||{};const slug=cmsSlug(x);await q('UPDATE cms_items SET type=?,title=?,slug=?,subtitle=?,body=?,image_url=?,icon=?,data_json=?,sort_order=?,published=? WHERE id=?',[x.type,x.title,slug,x.subtitle||'',x.body||'',x.image_url||'',x.icon||'',cmsJson(x),Number(x.sort_order||0),Number(x.published??1),req.params.id]);await audit(req,'UPDATE','cms',req.params.id,`${x.type}:${x.title}`);res.json({ok:true})}catch(e){next(e)}})
app.delete('/api/admin/cms/:id',auth,admin,async(req,res,next)=>{try{await q('DELETE FROM cms_items WHERE id=?',[req.params.id]);await audit(req,'DELETE','cms',req.params.id);res.json({ok:true})}catch(e){next(e)}})
app.get('/api/admin/settings',auth,admin,async(req,res,next)=>{try{const r=await q('SELECT setting_key,setting_value FROM site_settings');res.json(Object.fromEntries(r.map(x=>[x.setting_key,x.setting_value])))}catch(e){next(e)}})
app.put('/api/admin/settings',auth,admin,async(req,res,next)=>{try{for(const [k,v] of Object.entries(req.body||{})){if(!/^[a-z0-9_]{1,100}$/i.test(k))continue;await q('INSERT INTO site_settings(setting_key,setting_value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)',[k,String(v??'').slice(0,50000)])}await audit(req,'UPDATE','settings','site');res.json({ok:true})}catch(e){next(e)}})
app.get('/api/admin/users',auth,admin,async(req,res,next)=>{try{res.json((await q('SELECT id,name,email,role,active,created_at,updated_at FROM users ORDER BY name')).map(safeUser))}catch(e){next(e)}})
app.post('/api/admin/users',auth,admin,async(req,res,next)=>{try{const x=req.body||{};if(!x.password||String(x.password).length<8)return res.status(400).json({message:'Password must be at least 8 characters.'});const h=await bcrypt.hash(x.password,12);const r=await q('INSERT INTO users(name,email,password_hash,role,active) VALUES (?,?,?,?,?)',[x.name,x.email,h,x.role||'staff',Number(x.active??1)]);await audit(req,'CREATE','user',r.insertId,x.email);res.status(201).json({id:r.insertId})}catch(e){next(e)}})
app.put('/api/admin/users/:id',auth,admin,async(req,res,next)=>{try{const x=req.body||{};await q('UPDATE users SET name=?,email=?,role=?,active=? WHERE id=?',[x.name,x.email,x.role||'staff',Number(x.active??1),req.params.id]);if(x.password){if(String(x.password).length<8)return res.status(400).json({message:'Password must be at least 8 characters.'});await q('UPDATE users SET password_hash=? WHERE id=?',[await bcrypt.hash(x.password,12),req.params.id])}await audit(req,'UPDATE','user',req.params.id,x.email);res.json({ok:true})}catch(e){next(e)}})
app.delete('/api/admin/users/:id',auth,admin,async(req,res,next)=>{try{
 const id=Number(req.params.id)
 if(id===Number(req.user.id)) return res.status(400).json({message:'You cannot delete the account you are currently signed in with.'})
 const rows=await q('SELECT id,email,role FROM users WHERE id=?',[id])
 const target=rows[0]
 if(!target) return res.status(404).json({message:'Staff account not found.'})
 if(target.role==='super_admin'){
  const c=(await q("SELECT COUNT(*) c FROM users WHERE role='super_admin' AND active=1"))[0].c
  if(Number(c)<=1) return res.status(400).json({message:'Keep at least one active Super Admin account.'})
 }
 await q('DELETE FROM users WHERE id=?',[id])
 await audit(req,'DELETE','user',id,target.email)
 res.json({ok:true})
}catch(e){next(e)}})
app.get('/api/admin/audit',auth,admin,async(req,res,next)=>{try{res.json(await q('SELECT a.*,u.name user_name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC LIMIT 500'))}catch(e){next(e)}})


// Hostinger single-app deployment: serve the built React frontend from the Node app.
const clientDist=path.join(__dirname,'..','client','dist')
app.use(express.static(clientDist,{index:false,maxAge:process.env.NODE_ENV==='production'?'1h':0}))
// The original EduFile CRM V3.0 is built as a separate browser SPA under /crm.
app.get(['/crm','/crm/','/crm/*'],(req,res,next)=>{
 res.sendFile(path.join(clientDist,'crm','index.html'),err=>{if(err) next(err)})
})
app.get('*',(req,res,next)=>{
 if(req.path==='/health'||req.path.startsWith('/api/')) return next()
 res.sendFile(path.join(clientDist,'index.html'),err=>{if(err) next(err)})
})

app.use((err,req,res,next)=>{console.error(err);if(String(err.message||'').startsWith('Origin not allowed:'))return res.status(403).json({message:'Request origin is not allowed.'});if(err.code==='ER_DUP_ENTRY')return res.status(409).json({message:'A record with the same unique value already exists.'});res.status(500).json({message:process.env.NODE_ENV==='production'?'Server error. Please try again.':err.message})})

initDb().then(()=>app.listen(PORT,()=>{console.log(`Edufile website + CRM running on port ${PORT}`);console.log('SITE_URL:',SITE_URL);console.log('Allowed origins:',allowed.join(', '))})).catch(e=>{console.error('Database initialization failed:',e);process.exit(1)})
