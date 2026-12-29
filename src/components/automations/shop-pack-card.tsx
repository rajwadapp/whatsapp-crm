"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Loader2, Store } from "lucide-react"
import { toast } from "sonner"

import { GatedButton } from "@/components/ui/gated-button"
import { useCan } from "@/hooks/use-can"

interface Missing {
  automations: string[]
  templates: string[]
}

/** One-click install of the jewellery shop pack. Hidden once it is all there. */
export function ShopPackCard({ onInstalled }: { onInstalled: () => void }) {
  const router = useRouter()
  const canInstall = useCan("edit-settings")
  const t = useTranslations("Automations.shopPack")
  const tGate = useTranslations("GatedButton")
  const [missing, setMissing] = useState<Missing | null>(null)
  const [installing, setInstalling] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch("/api/shop-pack")
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!cancelled && body?.missing) setMissing(body.missing)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  async function install() {
    setInstalling(true)
    try {
      const res = await fetch("/api/shop-pack", { method: "POST" })
      const body = await res.json().catch(() => null)
      if (!res.ok || !body?.added) {
        toast.error(body?.error ?? t("failed"))
        return
      }
      setMissing({ automations: [], templates: [] })
      toast.success(
        t("added", { automations: body.added.automations, templates: body.added.templates }),
        {
          description: t("addedNext"),
          duration: 10000,
          action: {
            label: t("openTemplates"),
            onClick: () => router.push("/settings?tab=templates"),
          },
        },
      )
      onInstalled()
    } catch {
      toast.error(t("failed"))
    } finally {
      setInstalling(false)
    }
  }

  if (!missing || missing.automations.length + missing.templates.length === 0) return null

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-4">
        <div
          className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-primary/10"
          aria-hidden
        >
          <Store className="h-5 w-5 text-primary" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">{t("title")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("description", {
              automations: missing.automations.length,
              templates: missing.templates.length,
            })}
          </p>
        </div>
      </div>
      <GatedButton
        canAct={canInstall}
        gateReason={tGate("reasons.addShopPack")}
        disabled={installing}
        onClick={install}
        className="bg-primary text-primary-foreground hover:bg-primary/90"
      >
        {installing && <Loader2 className="h-4 w-4 animate-spin" />}
        {installing ? t("adding") : t("add")}
      </GatedButton>
    </section>
  )
}
