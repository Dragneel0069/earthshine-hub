DROP POLICY IF EXISTS "Authenticated users can read chunks" ON public.rag_chunks;
CREATE POLICY "Platform admins can read chunks" ON public.rag_chunks
  FOR SELECT TO authenticated
  USING (public.has_platform_role((select auth.uid()), 'platform_admin'::public.platform_role));

DROP POLICY IF EXISTS "Authenticated users can read documents" ON public.rag_documents;
CREATE POLICY "Platform admins can read documents" ON public.rag_documents
  FOR SELECT TO authenticated
  USING (public.has_platform_role((select auth.uid()), 'platform_admin'::public.platform_role));