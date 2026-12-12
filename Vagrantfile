Vagrant.configure("2") do |config|
  # --------------------------------------------------
  # 1. Base box — Ubuntu 22.04 LTS
  # --------------------------------------------------
  config.vm.box      = "generic/ubuntu2204"
  config.vm.hostname = "devsecops-node"

  # --------------------------------------------------
  # 2. Network
  # --------------------------------------------------
  config.vm.network "private_network", ip: "192.168.56.10"
  config.vm.network "forwarded_port",  guest: 3000, host: 3000
  config.vm.network "forwarded_port",  guest: 4000, host: 4000

  # --------------------------------------------------
  # 3. Libvirt provider
  # --------------------------------------------------
  config.vm.provider "libvirt" do |v|
    v.memory = 4096
    v.cpus   = 2
  end

  # --------------------------------------------------
  # 4. DNS fix (required inside the libvirt guest)
  # --------https://github.com/Sen-Se1/devsecops-portfolio------------------------------------------
  config.vm.provision "shell", name: "dns-fix", inline: <<-SHELL
    set -e
    mkdir -p /etc/systemd/resolved.conf.d
    cat > /etc/systemd/resolved.conf.d/99-vagrant-dns.conf <<'EOF'
[Resolve]
DNS=1.1.1.1 8.8.8.8
FallbackDNS=9.9.9.9
Domains=~.
DNSSEC=no
EOF
    systemctl restart systemd-resolved
    resolvectl dns eth0 1.1.1.1 8.8.8.8 2>/dev/null || true
    resolvectl flush-caches
    for i in $(seq 1 15); do
      getent hosts archive.ubuntu.com >/dev/null 2>&1 && echo "DNS OK" && exit 0
      sleep 2
    done
    echo "ERROR: DNS still failing"; exit 1
  SHELL

  # --------------------------------------------------
  # 5. Ansible provisioning — Ubuntu > SSH > Docker > K3s
  # --------------------------------------------------
  config.vm.provision "ansible" do |ansible|
    ansible.playbook           = "ansible/playbooks/provision-vm.yml"
    ansible.become             = true
    ansible.verbose            = "v"
    ansible.compatibility_mode = "2.0"
    ansible.config_file        = "ansible/ansible.cfg"
  end
end
