'use client'

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { useToast } from '@/components/toast-provider';
import { createDoctorAccount } from '../_actions/create-doctor-account';
import { regenerateDoctorPassword } from '../_actions/regenerate-doctor-password';
import { removeDoctorAccount } from '../_actions/remove-doctor-account';
import { PasswordDialog } from './password-dialog';

export interface DoctorItem {
    id: string;
    name: string;
    matricula: string;
}

interface DoctorsPanelProps {
    doctors: DoctorItem[];
}

interface ShownPassword {
    doctorName: string;
    password: string;
}

export function DoctorsPanel({ doctors }: DoctorsPanelProps) {
    const router = useRouter();
    const { addToast } = useToast();
    const [name, setName] = useState('');
    const [matricula, setMatricula] = useState('');
    const [formError, setFormError] = useState<string | null>(null);
    const [isCreating, setIsCreating] = useState(false);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [confirmingRemoveId, setConfirmingRemoveId] = useState<string | null>(null);
    const [shownPassword, setShownPassword] = useState<ShownPassword | null>(null);

    // The password lives only in this state. Clear it when the panel unmounts.
    useEffect(() => () => setShownPassword(null), []);

    async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setFormError(null);
        setIsCreating(true);
        try {
            const response = await createDoctorAccount({ name, matricula });
            if ('error' in response) {
                setFormError(response.error);
                return;
            }
            setShownPassword({ doctorName: response.data.name, password: response.data.password });
            setName('');
            setMatricula('');
            router.refresh();
        } catch {
            setFormError('Erro inesperado. Tente novamente.');
        } finally {
            setIsCreating(false);
        }
    }

    async function handleRegenerate(doctor: DoctorItem) {
        setBusyId(doctor.id);
        try {
            const response = await regenerateDoctorPassword({ doctorAccountId: doctor.id });
            if ('error' in response) {
                addToast(response.error, 'error');
            } else {
                setShownPassword({ doctorName: doctor.name, password: response.data.password });
            }
        } catch {
            addToast('Erro inesperado. Tente novamente.', 'error');
        } finally {
            setBusyId(null);
        }
    }

    async function handleRemove(doctor: DoctorItem) {
        setBusyId(doctor.id);
        try {
            const response = await removeDoctorAccount({ doctorAccountId: doctor.id });
            if (response.error) {
                addToast(response.error, 'error');
            } else {
                addToast(`Médico removido. Consultas canceladas: ${response.data?.cancelled ?? 0}.`, 'success');
                setConfirmingRemoveId(null);
                router.refresh();
            }
        } catch {
            addToast('Erro inesperado. Tente novamente.', 'error');
        } finally {
            setBusyId(null);
        }
    }

    return (
        <section className='mx-auto space-y-6'>
            <Card>
                <CardHeader className='pb-2'>
                    <CardTitle className='text-xl md:text-2xl font-semibold'>Novo Médico</CardTitle>
                </CardHeader>
                <CardContent>
                    <form className='grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end' onSubmit={handleCreate}>
                        <div className='space-y-1'>
                            <Label htmlFor='doctor-name' className='font-semibold'>Nome</Label>
                            <Input
                                id='doctor-name'
                                placeholder='Ex: Dra. Ana Souza'
                                value={name}
                                onChange={(event) => setName(event.target.value)}
                                autoComplete='off'
                            />
                        </div>
                        <div className='space-y-1'>
                            <Label htmlFor='doctor-matricula' className='font-semibold'>Matrícula</Label>
                            <Input
                                id='doctor-matricula'
                                placeholder='Somente números, 4 a 20 dígitos'
                                inputMode='numeric'
                                value={matricula}
                                onChange={(event) => setMatricula(event.target.value)}
                                autoComplete='off'
                            />
                        </div>
                        <Button type='submit' className='bg-blue-600 text-white' disabled={isCreating}>
                            {isCreating ? <Loader2 className='w-4 h-4 mr-2 animate-spin' /> : null}
                            Cadastrar
                        </Button>
                    </form>
                    {formError && (
                        <p role='alert' className='text-sm text-red-600 mt-3'>{formError}</p>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader className='pb-2'>
                    <CardTitle className='text-xl md:text-2xl font-semibold'>Médicos Cadastrados</CardTitle>
                </CardHeader>
                <CardContent>
                    <section className='space-y-3'>
                        {doctors.length === 0 && (
                            <p className='text-sm text-gray-400 text-center py-6'>Nenhum médico cadastrado.</p>
                        )}
                        {doctors.map((doctor) => {
                            const isBusy = busyId === doctor.id;
                            const isConfirming = confirmingRemoveId === doctor.id;
                            return (
                                <article key={doctor.id} className='flex flex-col gap-3 border rounded-lg px-4 py-3 md:flex-row md:items-center md:justify-between'>
                                    <div className='flex flex-col gap-0.5'>
                                        <span className='font-medium'>{doctor.name}</span>
                                        <span className='text-sm text-gray-500'>Matrícula: {doctor.matricula}</span>
                                        {isConfirming && (
                                            <span className='text-sm text-red-600'>
                                                O acesso do médico será encerrado e as consultas futuras serão canceladas.
                                            </span>
                                        )}
                                    </div>
                                    <div className='flex flex-wrap gap-2'>
                                        {isConfirming ? (
                                            <>
                                                <Button
                                                    className='bg-red-600 text-white'
                                                    onClick={() => handleRemove(doctor)}
                                                    disabled={isBusy}
                                                >
                                                    {isBusy && <Loader2 className='w-4 h-4 mr-2 animate-spin' />}
                                                    Confirmar remoção
                                                </Button>
                                                <Button
                                                    className='bg-gray-200 text-zinc-900'
                                                    onClick={() => setConfirmingRemoveId(null)}
                                                    disabled={isBusy}
                                                >
                                                    Cancelar
                                                </Button>
                                            </>
                                        ) : (
                                            <>
                                                <Button
                                                    className='bg-gray-600 text-white'
                                                    onClick={() => handleRegenerate(doctor)}
                                                    disabled={isBusy}
                                                >
                                                    {isBusy ? <Loader2 className='w-4 h-4 mr-2 animate-spin' /> : <RefreshCw className='w-4 h-4 mr-2' />}
                                                    Regenerar senha
                                                </Button>
                                                <Button
                                                    className='bg-gray-200 text-zinc-900'
                                                    onClick={() => setConfirmingRemoveId(doctor.id)}
                                                    disabled={isBusy}
                                                >
                                                    <Trash2 className='w-4 h-4 mr-2' />
                                                    Remover
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </section>
                </CardContent>
            </Card>

            {shownPassword && (
                <PasswordDialog
                    doctorName={shownPassword.doctorName}
                    password={shownPassword.password}
                    onClose={() => setShownPassword(null)}
                />
            )}
        </section>
    );
}
