'use client'
// Retired. Bottle labels print from the Studio page (label button on each row);
// box labels live in lib/munbyn.js and print from Boxes and Studio.
export const dynamic = 'force-dynamic'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function LabelPage() {
  const router = useRouter()
  useEffect(() => { router.replace('/studio') }, [])
  return null
}
