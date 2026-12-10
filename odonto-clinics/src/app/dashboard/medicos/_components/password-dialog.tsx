'use client'

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check, Copy } from "lucide-react";
import { useToast } from "@/components/toast-provider";

interface PasswordDialogProps {
    doctorName: string;
    password: string;
    onClose: () => void;
}

export function PasswordDialog({ doctorName, password, onClose }: PasswordDialogProps) {
    const { addToast } = useToast();
    const [copied, setCopied] = useState(false);

    async function handleCopy() {
        try {
            await navigator.clipboard.writeText(password);
            setCopied(true);
            addToast('Senha copiada', 'success');
        } catch {
            addToast('Não foi possível copiar. Selecione e copie a senha manualmente.', 'error');
        }
    }

    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Senha do médico</DialogTitle>
                    <DialogDescription>
                        Esta senha aparece somente agora. Copie e envie ao médico, pois ela não poderá ser vista novamente.
                    </DialogDescription>
                </DialogHeader>

                <p className="text-sm font-medium text-gray-700">{doctorName}</p>

                <div className="flex gap-2">
                    <Input
                        readOnly
                        value={password}
                        className="font-mono"
                        autoComplete="off"
                        onFocus={(event) => event.target.select()}
                    />
                    <Button type="button" className="bg-gray-600 text-white shrink-0" onClick={handleCopy}>
                        {copied ? <Check className="w-4 h-4 mr-2" /> : <Copy className="w-4 h-4 mr-2" />}
                        Copiar
                    </Button>
                </div>

                <Button type="button" className="w-full font-semibold bg-black text-white" onClick={onClose}>
                    Já copiei, fechar
                </Button>
            </DialogContent>
        </Dialog>
    );
}
